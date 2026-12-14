<script lang="ts">
  export let narrow = false;
  export let className = '';
</script>
<div class={`${narrow ? 'reading-width' : 'page-width'} ${className}`}><slot /></div>
