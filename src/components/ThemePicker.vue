
<script setup lang="ts">
import { SunMoon } from 'lucide-vue-next'
import { useTheme } from '../composables/useTheme'
const theme = useTheme()
</script>

<template>
  <label class="theme-picker" title="Tema de la interfaz">
    <SunMoon :size="17" aria-hidden="true" />
    <select v-model="theme" aria-label="Tema de la interfaz">
      <option value="system">Sistema</option>
      <option value="light">Claro</option>
      <option value="dark">Oscuro</option>
    </select>
  </label>
</template>
