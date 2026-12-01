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
        // R3=75k / R4=10k，分压比 (75+10)/10 = 8.5
        cfg.adcDividerRatio   = 8.5f;
        cfg.batteryMinVoltage = 6.4f;
        cfg.batteryMaxVoltage = 8.4f;
        cfg.adcWindowSize     = 10;
        cfg.defaultCity       = "Shanghai";
        return cfg;
    }

} // namespace deskquad
