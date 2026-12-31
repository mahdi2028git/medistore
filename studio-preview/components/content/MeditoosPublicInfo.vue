<script setup lang="ts">
import PublicStoreInfo from '../../../frontend/components/PublicStoreInfo.vue'
const props = withDefaults(defineProps<{ kind?: 'about' | 'services' | 'contact' }>(), { kind:'about' })
const kind = computed(() => ['about','services','contact'].includes(props.kind) ? props.kind : 'about')
</script>
<template>
  <div data-meditoos-component="public-info" dir="rtl"><PublicStoreInfo :key="kind" :kind="kind" /></div>
</template>
