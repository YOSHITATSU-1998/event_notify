'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import HolidayJp from '@holiday-jp/holiday_jp';
import { supabase } from '@/lib/supabase';
import type { Event } from '@/types';
import EventSection from '@/components/EventSection';
import FeedbackBox from '@/components/FeedbackBox';
import VenueList from '@/components/VenueList';
import AppFooter from '@/components/AppFooter';

const MONTH_NAMES = [
  '1月', '2月', '3月', '4月', '5月', '6月',
  '7月', '8月', '9月', '10月', '11月', '12月',
];
const WEEK_DAYS = ['日', '月', '火', '水', '木', '金', '土'];

function parseDateStrToNoon(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function transDay(date: Date): string {
  const y = date.getFullYear();
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toYearMonthKey(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
}

function getClientJstTodayStr(): string {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const jst = new Date(utc + 3600000 * 9);
  const y = jst.getFullYear();
  const m = String(jst.getMonth() + 1).padStart(2, '0');
  const d = String(jst.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function CalendarClient({
  todayJst,
  initialYear,
  initialMonth,
  initialMonthEvents,
  eventsTableName,
}: {
  todayJst: string;
  initialYear: number;
  initialMonth: number;
  initialMonthEvents: Event[];
  eventsTableName: string;
}) {
  const initialDateObj = useMemo(() => parseDateStrToNoon(todayJst), [todayJst]);
  const initialYm = toYearMonthKey(initialYear, initialMonth);

  const [currentDate, setCurrentDate] = useState<Date>(
    () => new Date(initialYear, initialMonth, 1, 12, 0, 0)
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => initialDateObj);

  // 初期月1ヶ月分は ISR 焼き込み済みデータを使用（初回DB通信0・同月内タップ0ms）
  const [monthCache, setMonthCache] = useState<Record<string, Event[]>>(() => ({
    [initialYm]: initialMonthEvents,
  }));
  const fetchedMonthsRef = useRef<Set<string>>(new Set([initialYm]));

  const [loadingMonth, setLoadingMonth] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [shiftDates, setShiftDates] = useState<Record<string, boolean>>({});
  const [salesData, setSalesData] = useState<Record<string, number | null>>({});
  const [goalAmount, setGoalAmount] = useState<number>(0);

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();
  const currentYm = toYearMonthKey(currentYear, currentMonth);

  // タブを開きっぱなしで JST 00:00 を跨いだ場合は最新日のページへ再読み込み
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (getClientJstTodayStr() !== todayJst) {
        window.location.reload();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [todayJst]);

  // LocalStorage からシフト情報と売上情報を読み込み
  useEffect(() => {
    const shifts: Record<string, boolean> = {};
    const sales: Record<string, number | null> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
        try {
          const item = JSON.parse(localStorage.getItem(key) || '{}');
          if (item) {
            if (item.is_shift === true) shifts[key] = true;
            if (typeof item.sales !== 'undefined') sales[key] = item.sales;
          }
        } catch (e) {
          console.error(e);
        }
      }
    }
    setShiftDates(shifts);
    setSalesData(sales);
  }, []);

  // 表示月の目標金額を読み込み
  useEffect(() => {
    const storedGoal = localStorage.getItem(`goal-${currentYm}`);
    setGoalAmount(storedGoal ? parseInt(storedGoal, 10) || 0 : 0);
  }, [currentYm]);

  // 画面サイズ検知
  useEffect(() => {
    const checkScreenSize = () => setIsMobile(window.innerWidth <= 480);
    checkScreenSize();
    window.addEventListener('resize', checkScreenSize);
    return () => window.removeEventListener('resize', checkScreenSize);
  }, []);

  // 前月・次月など未取得の月へ移動したときだけ1ヶ月分を一括取得
  useEffect(() => {
    if (fetchedMonthsRef.current.has(currentYm)) {
      return;
    }

    let cancelled = false;
    const fetchOtherMonth = async () => {
      setLoadingMonth(true);
      const month1 = currentMonth + 1;
      const firstDay = `${currentYear}-${String(month1).padStart(2, '0')}-01`;
      const lastDayNum = new Date(currentYear, month1, 0).getDate();
      const lastDate = `${currentYear}-${String(month1).padStart(2, '0')}-${String(lastDayNum).padStart(2, '0')}`;

      try {
        const { data, error } = await supabase
          .from(eventsTableName)
          .select('*')
          .gte('date', firstDay)
          .lte('date', lastDate)
          .order('time', { ascending: true });

        if (!cancelled && !error && Array.isArray(data)) {
          fetchedMonthsRef.current.add(currentYm);
          setMonthCache((prev) => ({ ...prev, [currentYm]: data as Event[] }));
        }
      } catch (err) {
        console.error('月間データ取得エラー:', err);
      } finally {
        if (!cancelled) setLoadingMonth(false);
      }
    };

    void fetchOtherMonth();
    return () => {
      cancelled = true;
    };
  }, [currentYear, currentMonth, currentYm, eventsTableName]);

  const currentMonthEvents = useMemo(
    () => monthCache[currentYm] ?? [],
    [monthCache, currentYm]
  );

  const monthlyCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ev of currentMonthEvents) {
      counts[ev.date] = (counts[ev.date] || 0) + 1;
    }
    return counts;
  }, [currentMonthEvents]);

  const selectedDateStr = transDay(selectedDate);
  const selectedDayEvents = useMemo(() => {
    const selectedYm = selectedDateStr.slice(0, 7);
    const list = monthCache[selectedYm] ?? currentMonthEvents;
    return list.filter((ev) => ev.date === selectedDateStr);
  }, [monthCache, currentMonthEvents, selectedDateStr]);

  const monthlySalesTotal = useMemo(() => {
    let total = 0;
    const d = new Date(currentYear, currentMonth, 1);
    while (d.getMonth() === currentMonth) {
      total += salesData[transDay(d)] || 0;
      d.setDate(d.getDate() + 1);
    }
    return total;
  }, [currentYear, currentMonth, salesData]);
  const remainingGoal = Math.max(0, goalAmount - monthlySalesTotal);

  const calendar = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonth, 1, 12, 0, 0);
    const lastDay = new Date(currentYear, currentMonth + 1, 0, 12, 0, 0);
    const startDayOfWeek = firstDay.getDay();
    const daysInMonth = lastDay.getDate();

    const cells: Array<{ day: number; date: Date; isCurrentMonth: boolean }> = [];
    const prevMonthLastDay = new Date(currentYear, currentMonth, 0, 12, 0, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const day = prevMonthLastDay - i;
      cells.push({
        day,
        date: new Date(currentYear, currentMonth - 1, day, 12, 0, 0),
        isCurrentMonth: false,
      });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        day,
        date: new Date(currentYear, currentMonth, day, 12, 0, 0),
        isCurrentMonth: true,
      });
    }
    const remaining = 42 - cells.length;
    for (let day = 1; day <= remaining; day++) {
      cells.push({
        day,
        date: new Date(currentYear, currentMonth + 1, day, 12, 0, 0),
        isCurrentMonth: false,
      });
    }
    return cells;
  }, [currentYear, currentMonth]);

  const selectedDateTitle = `${selectedDate.getFullYear()}年${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日（${WEEK_DAYS[selectedDate.getDay()]}）のイベント`;

  const moveMonth = (delta: number) => {
    const newDate = new Date(currentYear, currentMonth + delta, 1, 12, 0, 0);
    setCurrentDate(newDate);
    if (
      newDate.getFullYear() === initialYear &&
      newDate.getMonth() === initialMonth
    ) {
      setSelectedDate(initialDateObj);
    } else {
      setSelectedDate(newDate);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-lg p-8">
          <h1 className="text-3xl font-bold text-center text-gray-800 mb-4 drop-shadow-lg">
            福岡イベントカレンダー
          </h1>

          {/* 個人管理ツール用ナビゲーション (ヘッダー) */}
          <div className="flex justify-center gap-4 mb-6">
            <Link
              href="/sales"
              className="flex-1 max-w-[160px] text-center bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold py-2.5 px-3 rounded-lg border border-emerald-200 text-sm shadow-sm transition-colors"
            >
              💰 売上管理{' '}
              <span className="text-[10px] bg-emerald-200 text-emerald-900 px-1 py-0.2 rounded ml-0.5 font-normal">
                β
              </span>
            </Link>
            <Link
              href="/shift"
              className="flex-1 max-w-[160px] text-center bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-semibold py-2.5 px-3 rounded-lg border border-indigo-200 text-sm shadow-sm transition-colors"
            >
              🚕 シフト入力{' '}
              <span className="text-[10px] bg-indigo-200 text-indigo-900 px-1 py-0.2 rounded ml-0.5 font-normal">
                β
              </span>
            </Link>
          </div>

          {/* 今日のイベントリンク */}
          <div className="text-center mb-8 border-b border-gray-200 pb-6">
            <Link
              href="/portal"
              className="inline-block bg-sky-500 hover:bg-sky-600 text-white font-medium px-6 py-3 rounded-lg shadow-2xl transition-colors duration-200 text-lg"
            >
              今日のイベントはこちら
            </Link>
          </div>

          {/* カレンダー */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-6">
              <button
                onClick={() => moveMonth(-1)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded transition-colors text-gray-700 font-medium flex items-center gap-1"
              >
                <span>←</span>
                <span>{MONTH_NAMES[(currentMonth + 11) % 12]}</span>
              </button>

              <h2 className="text-2xl font-semibold text-gray-800">
                {currentYear}年{MONTH_NAMES[currentMonth]}
              </h2>

              <button
                onClick={() => moveMonth(1)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded transition-colors text-gray-700 font-medium flex items-center gap-1"
              >
                <span>{MONTH_NAMES[(currentMonth + 1) % 12]}</span>
                <span>→</span>
              </button>
            </div>

            {goalAmount > 0 && (
              <div
                className={`text-center mb-6 rounded-lg py-2.5 px-4 max-w-sm mx-auto shadow-sm border ${
                  monthlySalesTotal >= goalAmount
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-orange-50 border-orange-200'
                }`}
              >
                {monthlySalesTotal >= goalAmount ? (
                  <>
                    <span className="text-sm font-semibold text-emerald-800">
                      🎉 目標達成！
                    </span>
                    <span className="text-lg font-black text-emerald-900 block mt-0.5">
                      おめでとうございます！
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-sm font-semibold text-orange-800">
                      🎯 目標まであと：
                    </span>
                    <span className="text-lg font-bold text-orange-900">
                      {remainingGoal.toLocaleString()} 円
                    </span>
                  </>
                )}
                <span
                  className={`text-xs block mt-1 ${
                    monthlySalesTotal >= goalAmount
                      ? 'text-emerald-700'
                      : 'text-orange-700'
                  }`}
                >
                  (目標: {goalAmount.toLocaleString()}円 / 売上:{' '}
                  {monthlySalesTotal.toLocaleString()}円)
                </span>
              </div>
            )}

            <div className="grid grid-cols-7 mb-2">
              {WEEK_DAYS.map((day, index) => (
                <div
                  key={day}
                  className={`text-center font-medium py-2 ${
                    index === 0
                      ? 'text-red-600'
                      : index === 6
                        ? 'text-blue-600'
                        : 'text-gray-700'
                  }`}
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendar.map((dayInfo, index) => {
                const dateString = transDay(dayInfo.date);
                const eventCount = dayInfo.isCurrentMonth
                  ? monthlyCounts[dateString] || 0
                  : 0;
                const isSelected = selectedDateStr === dateString;
                const isToday = todayJst === dateString;
                const isHoliday = HolidayJp.isHoliday(dayInfo.date);
                const weekDay = dayInfo.date.getDay();

                let textColor = 'text-gray-700';
                if (!dayInfo.isCurrentMonth) {
                  textColor = 'text-gray-300';
                } else if (isHoliday || weekDay === 0) {
                  textColor = 'text-red-600';
                } else if (weekDay === 6) {
                  textColor = 'text-blue-600';
                }

                return (
                  <button
                    key={index}
                    onClick={() => setSelectedDate(dayInfo.date)}
                    className={`
                      min-h-[80px] p-2 border border-gray-200 hover:bg-gray-50
                      flex flex-col items-center justify-start rounded relative
                      ${isSelected ? 'ring-2 ring-blue-500 bg-blue-50' : ''}
                      ${isToday ? 'bg-yellow-50' : ''}
                    `}
                  >
                    <span className={`text-sm font-medium ${textColor} mb-1`}>
                      {dayInfo.day}
                    </span>

                    {dayInfo.isCurrentMonth && shiftDates[dateString] && (
                      <span className="shift-badge-taxi" title="出勤日">
                        🚕
                      </span>
                    )}

                    {dayInfo.isCurrentMonth && eventCount > 0 && (
                      <span
                        className={`${isMobile ? 'text-xs px-2 py-1' : 'text-sm px-3 py-1.5'} rounded font-medium ${
                          eventCount >= 5
                            ? 'bg-red-100 text-red-800'
                            : eventCount >= 3
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {eventCount}件
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* イベント詳細 */}
          <div className="border-t border-gray-200 pt-6">
            <EventSection
              title={selectedDateTitle}
              events={selectedDayEvents}
              loading={loadingMonth}
            />

            <FeedbackBox />
            <VenueList />

            <div className="mt-6 pt-4 border-t border-gray-100 flex justify-center gap-4 max-w-sm mx-auto">
              <Link
                href="/sales"
                className="flex-1 text-center bg-gray-50 hover:bg-gray-100 text-gray-700 font-medium py-2 px-3 rounded-lg border border-gray-200 text-xs transition-colors shadow-sm"
              >
                💰 売上管理 β
              </Link>
              <Link
                href="/shift"
                className="flex-1 text-center bg-gray-50 hover:bg-gray-100 text-gray-700 font-medium py-2 px-3 rounded-lg border border-gray-200 text-xs transition-colors shadow-sm"
              >
                🚕 シフト入力 β
              </Link>
            </div>

            <div className="mt-4 pt-3 border-t border-gray-100">
              <p className="text-blue-600 font-medium">
                <Link
                  href="/portal"
                  className="hover:underline inline-flex items-center gap-1"
                >
                  📅 今日のイベント情報はこちら
                </Link>
              </p>
            </div>

            <AppFooter />
          </div>
        </div>
      </div>
    </div>
  );
}
