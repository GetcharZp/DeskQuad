#include <deskquad/config/app_config.h>

namespace deskquad
{

    Config DefaultConfig()
    {
        Config cfg;
        cfg.apSsid         = "DeskQuad";
        cfg.apPassword     = "deskquad1234";
        cfg.ntpServer      = "ntp1.aliyun.com";
        cfg.ntpTimezone    = "CST-8";
        cfg.weatherApiBase = "http://api.seniverse.com/v3/weather/daily.json?key=";

        cfg.httpPort          = 80;
        // 电源改为外部 5V 模块后，R3/R4 = 10k/10k，分压比 (10+10)/10 = 2.0
        cfg.adcDividerRatio   = 2.0f;
        cfg.batteryMinVoltage = 4.5f;
        cfg.batteryMaxVoltage = 5.0f;
        cfg.adcWindowSize     = 10;
        cfg.defaultCity       = "Shanghai";
        return cfg;
    }

} // namespace deskquad
