<script setup>
import { computed } from 'vue'
const props = defineProps({
  title: String,
  subtitle: String,
  items: { type: Array, default: () => [] },
  total: { type: Number, default: 0 },
  unit: { type: String, default: 'pedidos' },
  period: String
})
const max = computed(() => Math.max(1, ...props.items.map(i => i.value)))
const pct = v => (props.total ? Math.round((v * 100) / props.total) : 0)
const summary = computed(() => props.items.map(i => `${i.label}: ${i.value}`).join(', '))
</script>

<template>
  <figure class="chart" role="img" :aria-label="`${title}. ${summary}. Total ${total} ${unit}.`">
    <figcaption>
      <h3>{{ title }}</h3>
      <p>{{ subtitle }}</p>
    </figcaption>
    <div class="bar-row" v-for="i in items" :key="i.label">
      <span class="bar-label">{{ i.label }}</span>
      <div class="bar-track"><div class="bar-fill" :style="{ width: (i.value / max * 100) + '%', background: i.color }"></div></div>
      <span class="bar-value">{{ i.value }} ({{ pct(i.value) }} %)</span>
    </div>
    <p class="chart-total">Total: {{ total }} {{ unit }} · Período: {{ period }}</p>
  </figure>
</template>
