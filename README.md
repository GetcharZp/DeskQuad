<div align="center" style="text-align: center;">
  <img src="./assets/logo.png" alt="logo" width="300" style="display: block; margin: 0 auto;" />
</div>

<p align="center">
   <a href="https://github.com/getcharzp/DeskQuad/fork" target="blank">
      <img src="https://img.shields.io/github/forks/getcharzp/DeskQuad?style=for-the-badge" alt="DeskQuad forks"/>
   </a>
   <a href="https://github.com/getcharzp/DeskQuad/stargazers" target="blank">
      <img src="https://img.shields.io/github/stars/getcharzp/DeskQuad?style=for-the-badge" alt="DeskQuad stars"/>
   </a>
   <a href="https://github.com/getcharzp/DeskQuad/pulls" target="blank">
      <img src="https://img.shields.io/github/issues-pr/getcharzp/DeskQuad?style=for-the-badge" alt="DeskQuad pull-requests"/>
   </a>
</p>

DeskQuad 是一款基于 ESP32-S3 构建的桌面四足机器人，集成表情显示、舵机动作、手势识别与 AI 对话。
固件负责运动、情感与交互，设备端 Web 控制台随固件一同打包进 LittleFS，开机即可通过浏览器遥控与配置。


## 功能

- 四足舵机动作与表情动画，支持遥控、随机自由模式与 AI 驱动的情绪表达
- 豆包实时语音：唤醒词、连续对话、云端 ASR/TTS，保留 LLM 驱动动作与表情
- OLED 表情与时间天气展示，Web / 手势 / 语音交互
- 摄像头手势识别，多模态情感融合
- 内置 Web 控制台（Vue 3），设备开热点即可访问，无需额外安装 App，首页支持一键抓拍摄像头画面


## 快速开始

构建、烧录与访问方式见 [firmware/README.md](./firmware/README.md)。

## 硬件

主控底板、原理图和嘉立创生产文件见 [hardware/README.md](./hardware/README.md)；
免螺丝装配的 3D 打印外壳与四肢（STEP/STL、试装件和参数化建模脚本）见
[hardware/enclosure/README.md](./hardware/enclosure/README.md)；
OLED、OV2640（两组 1×9）、ESP32-S3、MAX98357、INMP441（两组 1×3）的
排针/排母引脚定义见
[hardware/connectors.md](./hardware/connectors.md)。

## License

[MIT](./LICENSE)
