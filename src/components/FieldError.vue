<script setup>
// Forms rule (0.13.11): the reason a 400 gave for one field, as plain text under the control.
defineProps({ text: { type: String, default: '' } })
</script>

<template>
  <span v-if="text" class="tt-error" role="alert">{{ text }}</span>
</template>
