// battery.h 采样电压（当前底板未使用）
//
// 底板改为外部 5V 模块后，已移除分压电阻和网页电源卡片；
// 保留这组文件是为了电池数学单元测试和以后可能的外部电压监测。
// 采样是非阻塞的：每次 Update 最多读一次 ADC，凑满窗口后才发布新读数。

#pragma once

#include <deskquad/config/app_config.h>
#include <deskquad/core/battery_math.h>

// BatteryMonitor 通过分压电阻测量电池电压
class BatteryMonitor
{
public:
    // 构造函数
    //
    // # Params:
    //
    //	config: 运行配置，提供采样引脚、窗口长度与分压比
    explicit BatteryMonitor(const deskquad::Config &config);

    void Begin();

    // Update 推进一次采样，需在每次主循环中调用
    void Update();

    // Voltage 返回最近一次发布的电池电压 (V)
    float Voltage() const { return _voltage; }

    // Percentage 返回最近一次发布的电量百分比
    int Percentage() const { return _percentage; }

private:
    const deskquad::Config &_config;
    BatteryAverager _averager;
    unsigned long _lastSampleMs;
    float _voltage;
    int _percentage;
};
