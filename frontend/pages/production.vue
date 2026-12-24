<script setup>
import SabaMonthly from '../components/SabaMonthly.vue'
import {solar} from '../shared/saba-survey.mjs'
const route=useRoute(),preselectedDate=solar(typeof route.query.date==='string'?route.query.date:'')
useHead({ title: 'تولیدیار صبا | تولید و برنامه ماهانه', meta: [{ name: 'robots', content: 'noindex,nofollow' }] })

const plannerState=ref('checking'),plannerAccount=ref(null),plannerGoods=ref([]),view=ref('daily')
async function loadPlanner(){
 plannerState.value='checking'
 try{
  const session=await $fetch('/api/admin/session',{cache:'no-store',retry:0})
  if(session?.role!=='admin'){plannerState.value='denied';return}
  if(typeof session.sabaDraftId==='string')plannerAccount.value=session.sabaDraftId
  const data=await $fetch('/api/admin/saba-planner-goods',{cache:'no-store',retry:0})
  plannerGoods.value=data.rows.filter(g=>[1,2].includes(g.shop))
  if(!plannerGoods.value.length){plannerState.value='error';return}
  plannerState.value='ready';view.value='planner'
 }catch{plannerState.value='denied'}
}
onMounted(loadPlanner)

const workshop = ref(['1','2'].includes(route.query.workshop)?route.query.workshop:'1')
const date = ref(new Date().toLocaleDateString('fa-IR'))
const productName = ref('')
const goodCount = ref('')
const consumedWithoutWaste = ref('')
const wasteMeters = ref('')
const note = ref('')
const message = ref('')
const busy = ref(false)
const history = ref([])

const totalConsumption = computed(() => {
  const base = Number(String(consumedWithoutWaste.value).replace(/,/g, '.')) || 0
  const waste = Number(String(wasteMeters.value).replace(/,/g, '.')) || 0
  return +(base + waste).toFixed(3)
})

function save() {
  if (!goodCount.value || !consumedWithoutWaste.value) {
    message.value = 'تعداد کار و مقدار مصرفی بدون ضایعات الزامی است.'
    return
  }
  busy.value = true
  message.value = ''

  const row = {
    id: crypto.randomUUID(),
    workshop: workshop.value,
    date: date.value,
    productName: productName.value || '—',
    goodCount: Number(goodCount.value) || 0,
    consumedWithoutWaste: Number(String(consumedWithoutWaste.value).replace(/,/g, '.')) || 0,
    wasteMeters: Number(String(wasteMeters.value).replace(/,/g, '.')) || 0,
    totalConsumption: totalConsumption.value,
    note: note.value,
    createdAt: new Date().toISOString()
  }

  // فعلاً فقط در مرورگر ذخیره می‌شود (بعداً به API وصل می‌شود)
  const key = 'meditoos-production-' + workshop.value
  const prev = JSON.parse(localStorage.getItem(key) || '[]')
  prev.unshift(row)
  localStorage.setItem(key, JSON.stringify(prev.slice(0, 100)))
  history.value = prev

  message.value = 'ثبت شد. مصرف واقعی: ' + totalConsumption.value + ' متر'
  goodCount.value = ''
  consumedWithoutWaste.value = ''
  wasteMeters.value = ''
  note.value = ''
  busy.value = false
}

function loadHistory() {
  const key = 'meditoos-production-' + workshop.value
  history.value = JSON.parse(localStorage.getItem(key) || '[]')
}

watch(workshop, loadHistory)
onMounted(loadHistory)
</script>

<template>
<main class="prod" :class="{wide:view==='planner'}" dir="rtl">
  <nav class="tabs" aria-label="تولید و برنامه">
    <button v-if="plannerState==='ready'" type="button" :class="{chosen:view==='planner'}" @click="view='planner'">برنامه ماهانه و پیشرفت</button>
    <a href="/surveys">فرم گزارش کارگاه‌ها</a>
  </nav>
  <p v-if="plannerState==='checking'" role="status">بررسی دسترسی برنامه خصوصی…</p>
  <p v-if="plannerState==='error'" role="alert">فهرست تولید دریافت نشد؛ <button type="button" @click="loadPlanner">تلاش دوباره</button></p>
  <section v-if="plannerState==='ready'" v-show="view==='planner'">
    <SabaMonthly :catalog="plannerGoods" :snapshot="{jobs:[]}" :account="plannerAccount" :initial-shop="workshop" :initial-date="preselectedDate" :standalone="true" @back="view='planner'"/>
  </section>
  <div v-show="view==='daily'||plannerState!=='ready'">
  <header>
    <h1>ثبت تولید روزانه</h1>
    <p>کارگاه‌ها هر روز این فرم را پر کنند · محاسبه خودکار مصرف</p>
  </header>

  <p v-if="message" class="msg">{{ message }}</p>

  <section class="form-card">
    <label>
      کارگاه
      <select v-model="workshop">
        <option value="1">کارگاه ۱</option>
        <option value="2">کارگاه ۲</option>
      </select>
    </label>

    <label>
      تاریخ
      <input v-model="date" type="text" placeholder="۱۴۰۵/۱۰/۰۳">
    </label>

    <label>
      نام / کد محصول (اختیاری)
      <input v-model="productName" type="text" placeholder="مثلاً کاور کفش نایلونی">
    </label>

    <label>
      تعداد کار سالم
      <input v-model="goodCount" type="number" min="0" step="1" required>
    </label>

    <label>
      مقدار مصرفی بدون ضایعات (متر)
      <input v-model="consumedWithoutWaste" type="number" min="0" step="0.01" required>
    </label>

    <label>
      متر ضایعات (تکه‌های غیرقابل استفاده)
      <input v-model="wasteMeters" type="number" min="0" step="0.01">
    </label>

    <div class="calc total">
      <span>مصرف واقعی کل:</span>
      <strong>{{ totalConsumption }} متر</strong>
    </div>

    <label>
      توضیح (اختیاری)
      <textarea v-model="note" rows="2"></textarea>
    </label>

    <button @click="save" :disabled="busy">ثبت گزارش</button>
  </section>

  <section v-if="history.length" class="history">
    <h2>آخرین ثبت‌های کارگاه {{ workshop }}</h2>
    <div v-for="r in history.slice(0, 10)" :key="r.id" class="row">
      <div>{{ r.date }} · {{ r.productName }}</div>
      <div>سالم: {{ r.goodCount }} · مصرف بدون ضایعات: {{ r.consumedWithoutWaste }} · کل: {{ r.totalConsumption }} متر</div>
    </div>
  </section>
  </div>
</main>
</template>

<style scoped>
.prod {
  max-width: 520px;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  font-family: system-ui, Tahoma, sans-serif;
  background: #f7f8fa;
  min-height: 100vh;
}
.prod.wide{max-width:1180px}
.tabs{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:16px}
.tabs a,.tabs button{box-sizing:border-box;font:inherit;min-height:44px;background:#e6eeef;color:#15454c;text-decoration:none;padding:9px 13px;border-radius:10px;margin:0}
.tabs .chosen{background:#125d57;color:white}
header {
  margin-bottom: 1.5rem;
}
h1 {
  font-size: 1.4rem;
  margin: 0 0 0.3rem;
}
header p {
  color: #555;
  margin: 0;
  font-size: 0.95rem;
}
.msg {
  background: #e8f5e9;
  color: #1b5e20;
  padding: 0.7rem 1rem;
  border-radius: 8px;
  margin-bottom: 1rem;
}
.form-card {
  background: #fff;
  border-radius: 12px;
  padding: 1.2rem;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
label {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.9rem;
  color: #333;
}
input, select, textarea {
  padding: 0.55rem 0.7rem;
  border: 1px solid #ccc;
  border-radius: 8px;
  font-size: 1rem;
  font-family: inherit;
}
.calc {
  background: #f0f4f8;
  padding: 0.6rem 0.8rem;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  font-size: 0.95rem;
}
.calc.total {
  background: #e3f2fd;
  font-weight: 600;
}
button {
  margin-top: 0.5rem;
  padding: 0.75rem;
  background: #1565c0;
  color: #fff;
  border: none;
  border-radius: 8px;
  font-size: 1.05rem;
  cursor: pointer;
}
button:disabled {
  opacity: 0.6;
}
.history {
  margin-top: 2rem;
}
.history h2 {
  font-size: 1.1rem;
  margin-bottom: 0.8rem;
}
.row {
  background: #fff;
  padding: 0.7rem 0.9rem;
  border-radius: 8px;
  margin-bottom: 0.5rem;
  font-size: 0.9rem;
  box-shadow: 0 1px 2px rgba(0,0,0,0.04);
}
.row div:last-child {
  color: #555;
  margin-top: 0.2rem;
}
</style>
