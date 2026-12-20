<script setup lang="ts">
withDefaults(defineProps<{ message: string; loading?: boolean; title?: string }>(), {
  title: '장소 정보를 불러오지 못했습니다.',
})
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="empty load-error" role="alert">
    <strong>{{ title }}</strong>
    <p>{{ message }}</p>
    <button class="btn primary small" type="button" :disabled="loading" @click="$emit('retry')">
      {{ loading ? '불러오는 중...' : '다시 시도' }}
    </button>
  </div>
</template>
