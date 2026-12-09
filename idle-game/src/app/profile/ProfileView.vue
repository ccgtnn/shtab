<script setup lang="ts">
import { formatDecimal } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { computed } from 'vue'
import { cognitiveIndex,gameLevels,weeklyChange,trainingStreak,sparkline,type SaveState,type ProfileHistory } from '../../meta'
import { gameNames,rankLabel } from '../training/labels'
import { gameIcons } from '../brain/game-icons'
import { rankIcon } from '../brain/rank-icons'
import { profileArt } from './profile-art'
import './profile.css'
const props=defineProps<{state:SaveState;history:ProfileHistory|null}>()
defineEmits<{back:[]}>()
const index=computed(()=>cognitiveIndex(props.state))
const change=computed(()=>props.history?weeklyChange(props.state,props.history.days,props.history.today):null)
const streak=computed(()=>props.history?trainingStreak(props.history.active_days,props.history.today):null)
const cards=computed(()=>gameLevels(props.state).map(g=>({...g,stats:props.history?.totals.find(t=>t.game===g.game),segments:props.history?sparkline(props.history.days,g.game,props.history.today):[]})))
</script>
<template>
  <section class="profile-view">
    <ScreenHeader title="Когнитивный профиль" @back="$emit('back')" />
    <section class="ship-placeholder">
      <h2>Когнитивный индекс</h2>
      <div class="profile-index-ring">
        <img :src="profileArt.ring" width="180" height="180" alt="">
        <strong class="profile-index">{{ index }}</strong>
      </div>
      <p :class="change!==null&&change>0?'profile-positive':'profile-muted'">{{ change===null?'—':change>0?'+'+change:change<0?'−'+Math.abs(change):'0' }} за неделю</p>
      <p class="profile-streak"><img :src="profileArt.flame" width="24" height="24" alt="">Серия дней: {{ streak===null?'—':streak }}</p>
      <p class="ship-small">Игровой показатель, не медицинская оценка и не тест IQ.</p>
    </section>
    <section v-for="card in cards" :key="card.game" class="ship-placeholder profile-card" :data-game="card.game">
      <h3><span v-if="card.game==='navigator'" class="navigator-icon" aria-hidden="true">🧭</span><img v-else :src="gameIcons[card.game]" width="48" height="48" alt="">{{ gameNames[card.game] }}</h3>
      <p class="profile-rank"><img :src="rankIcon(card.rank)" width="24" height="24" alt="">{{ rankLabel(card.rank) }} · ранг {{ card.rank }}</p>
      <dl class="ship-feed">
        <dt>Сложность d</dt><dd>{{ card.difficulty }}</dd>
        <dt>Уровень L</dt><dd>{{ card.level }}</dd>
        <dt>Средний q (7 сессий)</dt><dd>{{ card.stats?formatDecimal(card.stats.recent_avg_q*100)+'%':'—' }}</dd>
        <dt>Всего сессий</dt><dd>{{ history?card.stats?.total_sessions??0:'—' }}</dd>
      </dl>
      <template v-if="history">
        <svg v-if="card.segments.length" class="profile-spark" viewBox="0 0 120 40" role="img" aria-label="Лучший уровень за 30 дней">
          <template v-for="(segment,i) in card.segments" :key="i">
            <polyline v-if="segment.length>1" :points="segment.map(p=>p.x+','+p.y).join(' ')" fill="none" stroke="currentColor" stroke-width="1.5"/>
            <circle v-for="(p,j) in segment" :key="j" :cx="p.x" :cy="p.y" r="1.4" fill="currentColor"/>
          </template>
        </svg>
        <p v-else class="ship-small">Нет сессий за 30 дней</p>
      </template>
      <p v-else class="ship-small">график появится при подключении</p>
    </section>
  </section>
</template>
