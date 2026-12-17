<script setup lang="ts">
defineProps<{ message: string; loading?: boolean }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="empty load-error" role="alert">
    <strong>장소 정보를 불러오지 못했습니다.</strong>
    <p>{{ message }}</p>
    <button class="btn primary small" type="button" :disabled="loading" @click="$emit('retry')">
      {{ loading ? '불러오는 중...' : '다시 시도' }}
    </button>
  </div>
</template>
