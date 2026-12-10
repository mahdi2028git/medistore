<script setup>
const route = useRoute()
const { data, error } = await useFetch('/api/products')
const product = computed(() => data.value?.find(row => String(row.id) === route.params.id))
if (error.value) throw createError({ statusCode: 503, statusMessage: 'Catalog unavailable' })
if (!product.value) throw createError({ statusCode: 404, statusMessage: 'Product not found' })
const { cart, add } = useStoreCart()
const count = computed(() => cart.value.find(row => row.id === product.value?.id)?.quantity || 0)
useHead(() => ({ title: product.value?.name + ' | مدی‌طوس' }))
</script>

<template>
  <main v-if="product">
    <nav><NuxtLink to="/">بازگشت به فروشگاه</NuxtLink></nav>
    <article>
      <h1>{{ product.name }}</h1>
      <p>{{ product.price_rial == null ? 'قیمت نیازمند استعلام است' : Number(product.price_rial).toLocaleString('fa-IR') + ' ریال' }}</p>
      <button @click="add(product)">افزودن به سبد درخواست</button>
      <p v-if="count" role="status">تعداد در سبد شما {{ count.toLocaleString('fa-IR') }}</p>
    </article>
  </main>
</template>
