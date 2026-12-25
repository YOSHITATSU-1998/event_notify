'use client';

import { useCallback, useEffect, useState } from 'react';

type WeatherInfo = {
  icon: string;
  text: string;
  temp: number;
  timeStr: string;
};

const WEATHER_MAP: Record<number, { icon: string; text: string }> = {
  0: { icon: '☀', text: '晴れ' },
  1: { icon: '☀', text: '晴れ' },
  2: { icon: '⛅', text: '曇り' },
  3: { icon: '☁', text: '曇り' },
  45: { icon: '🌫', text: '霧' },
  48: { icon: '🌫', text: '霧' },
  51: { icon: '☔', text: '小雨' },
  53: { icon: '☔', text: '小雨' },
  55: { icon: '☔', text: '小雨' },
  61: { icon: '☔', text: '雨' },
  63: { icon: '☔', text: '雨' },
  65: { icon: '☔', text: '雨' },
  71: { icon: '☃', text: '雪' },
  73: { icon: '☃', text: '雪' },
  75: { icon: '☃', text: '雪' },
  80: { icon: '⚡', text: '雷雨' },
  81: { icon: '⚡', text: '雷雨' },
  82: { icon: '⚡', text: '雷雨' },
  95: { icon: '⚡', text: '雷雨' },
  96: { icon: '⚡', text: '雷雨' },
  99: { icon: '⚡', text: '雷雨' },
};

/**
 * 福岡市の現在天気バナー。
 * 外部API待ちでイベント一覧の描画を遅らせないようクライアント側で非同期取得し、
 * 固定高さ（h-[54px]）を事前確保することで画面ズレ（CLS）を 0 に抑える。
 */
export function PortalWeatherBanner() {
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [failed, setFailed] = useState(false);

  const fetchWeather = useCallback(async () => {
    try {
      const response = await fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=33.59&longitude=130.40&current=temperature_2m,weather_code&timezone=Asia/Tokyo',
        { signal: AbortSignal.timeout(5000) }
      );
      if (!response.ok) throw new Error('Weather API error');
      const data = (await response.json()) as {
        current?: { temperature_2m?: number; weather_code?: number };
      };
      if (
        typeof data.current?.temperature_2m !== 'number' ||
        typeof data.current?.weather_code !== 'number'
      ) {
        throw new Error('Invalid weather response');
      }

      const mapped = WEATHER_MAP[data.current.weather_code] || {
        icon: '☁',
        text: '曇り',
      };
      const timeStr = new Date().toLocaleTimeString('ja-JP', {
        hour: '2-digit',
        minute: '2-digit',
      });

      setWeather({
        icon: mapped.icon,
        text: mapped.text,
        temp: Math.round(data.current.temperature_2m),
        timeStr,
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void fetchWeather();
    const interval = window.setInterval(() => void fetchWeather(), 1800000);
    const handleVisibility = () => {
      if (!document.hidden) void fetchWeather();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchWeather]);

  return (
    <div className="h-[54px] flex justify-center items-center gap-2.5 bg-sky-50 border border-sky-100 text-sky-800 font-bold px-3 rounded-lg text-lg mb-6 shadow-sm">
      {weather ? (
        <>
          <span className="text-2xl">{weather.icon}</span>
          <span>
            {weather.text} / 気温: {weather.temp}℃
          </span>
          <span className="text-xs text-gray-400 font-normal">
            ({weather.timeStr}更新)
          </span>
        </>
      ) : failed ? (
        <span className="text-xs text-slate-500 font-normal">
          福岡市の天気を取得できませんでした
        </span>
      ) : (
        <span className="text-sm text-sky-700 font-medium">
          福岡市の天気を確認中...
        </span>
      )}
    </div>
  );
}
