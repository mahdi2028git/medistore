import {additionalProductionProducts} from './saba-additional-public-catalog.mjs'

// Explicitly verified finished product families from the production catalog.
// No cut pieces, raw materials, consumables, scrap or component-only trousers.
// This public storefront allow-list neither updates nor removes source records.
const finishedSlugs=new Set([
 'surgeon-cap','large-fenestrated-drape','elastic-sheet-80-220','sheet-roll',
 'toilet-cover','gown-cap-set-120','gown-cap-trousers-mri','gown-trousers-mri',
 'patient-set-other-variants','cloth-nursing-shirt','cloth-women-patient',
 'cloth-men-patient','ivf-patient-bag','grey-patient-bag','leather-style-patient-bag'
])
export const publicAdditionalProductionProducts=Object.freeze(additionalProductionProducts.filter(p=>finishedSlugs.has(p.slug)))
export const publicAdditionalProductBySlug=slug=>publicAdditionalProductionProducts.find(p=>p.slug===slug)||null
export const publicAdditionalProductGroups=Object.freeze([...new Set(publicAdditionalProductionProducts.map(p=>p.group))])
