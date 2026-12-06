<script setup lang="ts">
import { gameIcons,type GameIconId } from './game-icons'
import { rankLabel } from '../training/labels'
import { rankIcon } from './rank-icons'
defineProps<{title:string;game:GameIconId;rank:number;rankName:string;rule:string}>()
defineEmits<{start:[];back:[]}>()
const robot=import.meta.env.BASE_URL+'art/rules-robot.webp'
</script>
<template>
  <section class="ship-placeholder brain-rules">
    <img class="brain-rule-icon" :src="gameIcons[game]" width="96" height="96" decoding="async" alt="">
    <h2>{{ title }}</h2>
    <div class="brain-rule-text">
      <img :src="robot" width="96" height="96" alt="">
      <div>
        <p class="brain-rank"><img :src="rankIcon(rank)" width="48" height="48" alt=""> <span>Ранг {{ rank }} · {{ rankLabel(rank) }}<br>{{ rankName }}</span></p>
        <p>{{ rule }}</p>
      </div>
    </div>
    <div class="brain-example"><slot /></div>
    <div class="ship-actions">
      <button class="ship-button" @click="$emit('start')">Начать</button>
      <button class="ship-button" @click="$emit('back')">Назад</button>
    </div>
  </section>
</template>
