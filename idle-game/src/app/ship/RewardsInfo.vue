<script setup lang="ts">
import { economyConfig as config } from '../../meta'
import { formatInteger,formatDecimal,formatNights } from '../format-number'
defineProps<{settings?:{target_bedtime:string;target_wake:string}}>()
const clock=(value:string)=>value.slice(0,5).replace(/^0/,'')
defineEmits<{close:[]}>()
</script>
<template>
 <Teleport to="body"><div class="rewards-overlay" @click.self="$emit('close')" @keydown.esc="$emit('close')">
 <section class="rewards-info" role="dialog" aria-modal="true" aria-label="За что награды">
  <header><h2>За что награды</h2><button class="ship-button" aria-label="Закрыть" @click="$emit('close')">×</button></header>
  <p>Отбой — время, когда ты лёг спать. «До цели» значит не позже времени, которое ты выбрал в Штабе. Идеальный сон: лёг до {{ clock(settings?.target_bedtime??'23:00') }} и встал до {{ clock(settings?.target_wake??'09:00') }}. Обе границы включительно; сон должен быть записан. За одну запись сна без выполненных целей награды нет.</p>
  <p>Отжимания и приседания: {{ config.reps.crystalsPerRep }} 💎 за повтор, до {{ config.reps.dailyLimit }} в день за каждое.</p>
  <dl>
   <dt>Отбой до цели</dt><dd>Одна доля общего бюджета {{ formatInteger(config.wellbeing.crystals) }} 💎 и {{ formatDecimal(config.wellbeing.hours) }} часов ресурсов. Если есть привычки, бюджет делится на три части, иначе на две.</dd>
   <dt>Подъём до цели</dt><dd>Ещё одна такая же доля общего бюджета за записанный сон и подъём не позже цели.</dd>
   <dt>Идеальный сон</dt><dd>Ещё {{ formatInteger(config.idealSleep.crystals) }} 💎 за ночь, один раз за день.</dd>
   <dt>Сон на неделе</dt><dd>С понедельника по воскресенье, подряд не обязательно. <span v-for="bonus in config.sleepWeek" :key="bonus.nights">{{ formatNights(bonus.nights) }} — ещё {{ formatInteger(bonus.crystals) }} 💎. </span>Каждый бонус выдаётся один раз за неделю.</dd>
   <dt>Штанга</dt><dd>{{ formatInteger(config.barbell.crystals) }} 💎 и {{ formatDecimal(config.barbell.hours) }} часов ресурсов.</dd>
   <dt>Рекорд в штанге</dt><dd>Ещё {{ formatInteger(config.barbell.prCrystals) }} 💎 и {{ formatDecimal(config.barbell.prHours) }} часа ресурсов.</dd>
   <dt>Привычки</dt><dd>Треть бюджета подъёма, отбоя и привычек, пропорционально выполненным очкам. Награду можно добрать после новых отметок.</dd>
   <dt>Дела</dt><dd>{{ config.tasks.crystalsPerWeight }} за единицу веса, до {{ config.tasks.crystalsPerWeight*config.tasks.dailyWeightCap }} в день. Вес главного дела сюда не входит.</dd>
   <dt>Дело дня</dt><dd>{{ formatInteger(config.mainTask.crystals) }} 💎 и {{ formatDecimal(config.mainTask.hours) }} час ресурсов.</dd>
   <dt>Очки сундука</dt><dd>Штанга +{{ config.chest.points.barbell }}, идеальный сон +{{ config.chest.points.ideal_sleep }}, дело дня +{{ config.chest.points.main_task }}. За {{ config.chest.threshold }} очков можно выбрать SSR-героиню.</dd>
  </dl>
  <p>Жёлтая точка — ждёт получения, зелёная — выполнено и забрано, красная — не выполнено, серая — нет данных или день ещё не наступил.</p>
  <p>Награды доступны за сегодня и вчера. Серии и действующие сезонные бонусы могут увеличивать соответствующие награды. Дополнительные кристаллы идеального сна фиксированы.</p>
 </section></div></Teleport>
</template>
<style scoped>
.rewards-overlay{position:fixed;inset:0;z-index:100;background:#050a14c9;display:grid;place-items:center;padding:16px}
.rewards-info{width:min(100%,480px);max-height:90dvh;overflow:auto;background:var(--ship-bg);color:var(--ship-text);border:1px solid #99814b;border-radius:16px;padding:16px;font-size:.9rem;line-height:1.45}
header{display:flex;align-items:center;justify-content:space-between}h2{margin:0;font-size:1.2rem}dt{font-weight:700;margin-top:12px;color:var(--ship-accent)}dd{margin:4px 0}header button{font-size:1.5rem}
</style>
