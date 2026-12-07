<script setup lang="ts">
import { ref, computed } from "vue";
const props = withDefaults(defineProps<{ start?: number }>(), { start: 0 });
const count = ref(props.start);
const double = computed(() => count.value * 2);
</script>
<template>
  <div>
    <p>Valeur : <strong data-testid="count">{{ count }}</strong> — double : {{ double }}</p>
    <button type="button" aria-label="Diminuer" @click="count--">−</button>
    <button type="button" aria-label="Augmenter" @click="count++">+</button>
  </div>
</template>
