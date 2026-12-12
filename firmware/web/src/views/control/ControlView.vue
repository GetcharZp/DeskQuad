<script setup>
import CameraCard from '@/components/CameraCard.vue';
import CommandGrid from '@/components/CommandGrid.vue';
import DirectionPad from '@/components/DirectionPad.vue';
import { sendCommand } from '@/api/deskquad';
import {
  expressionActions,
  freeModeActions,
  networkActions,
  poseActions,
} from '@/constants/actions';
import { useToast } from '@/composables/useToast';

const { toast } = useToast();

async function run(action) {
  try {
    await sendCommand(action.id);
    toast(`已发送：${action.label}`, 'success');
  } catch {
    toast('发送失败，请检查设备连接', 'error');
  }
}
</script>

<template>
  <div class="control-page">
    <div class="control-columns">
      <section class="card">
        <h2 class="card-title">摄像头</h2>
        <CameraCard />
      </section>

      <section class="card">
        <h2 class="card-title">方向</h2>
        <DirectionPad @command="run" />
      </section>

      <section class="card">
        <h2 class="card-title">姿态动作</h2>
        <CommandGrid :items="poseActions" :columns="3" @command="run" />
      </section>

      <section class="card">
        <h2 class="card-title">自由模式</h2>
        <CommandGrid :items="freeModeActions" :columns="2" @command="run" />
      </section>

      <section class="card">
        <h2 class="card-title">表情</h2>
        <CommandGrid :items="expressionActions" :columns="4" @command="run" />
      </section>

      <section class="card">
        <h2 class="card-title">时间与天气</h2>
        <CommandGrid :items="networkActions" :columns="2" @command="run" />
      </section>
    </div>
  </div>
</template>

<style scoped>
.control-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/*
 * 卡片高度差异较大（摄像头最高、自由模式最矮），用多列瀑布流排版，
 * 各列按内容自然堆叠，不会出现被同行卡片拉高的大片空白。
 */
.control-columns {
  columns: 1;
  column-gap: 14px;
}

.control-columns > .card {
  break-inside: avoid;
  margin-bottom: 14px;
}

.control-columns > .card:last-child {
  margin-bottom: 0;
}

.card-title {
  margin-bottom: 14px;
  font-size: 15px;
  font-weight: 700;
}

@media (min-width: 900px) {
  .control-columns {
    columns: 2;
  }
}

@media (min-width: 1400px) {
  .control-columns {
    columns: 3;
  }
}
</style>
