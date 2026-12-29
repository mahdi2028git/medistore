// One product family per row; stage and unit remain separate dimensions.
export function productionProductKind(r){
 const name=String(r?.name??r?.nameRaw??'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200d]/g,' '),code=String(r?.code??'')
 if(r?.stage==='cut'||/^2\d{6}$/.test(code)||/برش/.test(name))return 'برش'
 if(r?.unit==='ست'||/^4[01]\d{5}$/.test(code)&&/ست/.test(name)||/^ست\b/.test(name))return 'ست'
 if(/^42\d{5}$/.test(code)||/کیف|ساک/.test(name))return 'کیف'
 if(/روبالش/.test(name))return 'روبالشی'
 if(/ملحفه|ملافه|روملحفه/.test(name))return 'ملحفه'
 if(/(^|\s)شان(\s|$)/.test(name))return 'شان'
 if(/گان/.test(name))return 'گان'
 if(/^41\d{5}$/.test(code)||/لباس|اسکراب/.test(name))return 'لباس پارچه‌ای'
 if(/دست\s?پوش|دستکش/.test(name))return 'دستپوش'
 if(/رول/.test(name))return 'رول'
 if(/پیش\s?بند/.test(name))return 'پیش‌بند'
 if(/کلاه/.test(name))return 'کلاه'
 if(/شلوار/.test(name))return 'شلوار'
 return 'سایر محصولات'
}
export function productionKindTotals(rows){
 const out=new Map()
 for(const r of rows??[]){if(!Number.isFinite(r.quantity)||r.quantity<0||!r.unit)continue;const label=productionProductKind(r),k=label+'|'+r.unit;const old=out.get(k);out.set(k,{label,unit:r.unit,quantity:(old?.quantity??0)+r.quantity})}
 return [...out.values()]
}
