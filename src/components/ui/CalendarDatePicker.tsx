"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  isWithinInterval,
  isBefore,
  startOfDay,
} from "date-fns";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, ChevronDown } from "lucide-react";

interface CalendarDatePickerProps {
  startDate: string;
  endDate?: string;
  onDateChange: (start: string, end: string) => void;
  className?: string;
  isSingle?: boolean;
  align?: "left" | "right";
}

function safeParseDate(value?: string): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function CalendarDatePicker({
  startDate,
  endDate,
  onDateChange,
  className = "",
  isSingle = false,
  align = "left",
}: CalendarDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);

  const [currentMonth, setCurrentMonth] = useState<Date>(
    () => safeParseDate(startDate) || new Date()
  );

  const [selectingStart, setSelectingStart] = useState<Date | null>(() => safeParseDate(startDate));
  const [selectingEnd, setSelectingEnd] = useState<Date | null>(() => safeParseDate(endDate));

  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setSelectingStart(safeParseDate(startDate));
    setSelectingEnd(safeParseDate(endDate));
  }, [startDate, endDate]);

  const nextMonth = () => setCurrentMonth((m) => addMonths(m, 1));
  const prevMonth = () => setCurrentMonth((m) => subMonths(m, 1));

  const onDateClick = (day: Date) => {
    if (isSingle) {
      setSelectingStart(day);
      setSelectingEnd(day);
      onDateChange(format(day, "yyyy-MM-dd"), format(day, "yyyy-MM-dd"));
      setIsOpen(false);
      return;
    }

    if (selectingStart && selectingEnd) {
      setSelectingStart(day);
      setSelectingEnd(null);
    } else if (selectingStart && !selectingEnd) {
      if (isBefore(day, selectingStart)) {
        setSelectingEnd(selectingStart);
        setSelectingStart(day);
        onDateChange(format(day, "yyyy-MM-dd"), format(selectingStart, "yyyy-MM-dd"));
      } else {
        setSelectingEnd(day);
        onDateChange(format(selectingStart, "yyyy-MM-dd"), format(day, "yyyy-MM-dd"));
      }
      setIsOpen(false);
    } else {
      setSelectingStart(day);
      setSelectingEnd(null);
    }
  };

  const getDaysInMonth = () => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    const startPadding = start.getDay();
    const paddingDays = Array.from({ length: startPadding }).map(() => null);
    const days = eachDayOfInterval({ start, end });
    return [...paddingDays, ...days];
  };

  const days = getDaysInMonth();
  const weekDays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

  const formatDateLabel = () => {
    const parsedStart = safeParseDate(startDate);
    if (!parsedStart) return "Select Date";
    const parsedEnd = safeParseDate(endDate);
    if (isSingle || !parsedEnd || startDate === endDate) {
      return format(parsedStart, "MMM d, yyyy");
    }
    return `${format(parsedStart, "MMM d")} - ${format(parsedEnd, "MMM d, yyyy")}`;
  };

  // Normalize interval bounds so isWithinInterval never throws RangeError
  const normalizedInterval = (() => {
    if (!selectingStart || !selectingEnd) return null;
    const s = startOfDay(selectingStart);
    const e = startOfDay(selectingEnd);
    return isBefore(e, s) ? { start: e, end: s } : { start: s, end: e };
  })();

  return (
    <div className={`relative ${className}`} ref={popoverRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-full gap-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-4 py-3 text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 outline-none focus:border-blue-500 transition-all shadow-sm group"
      >
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-zinc-400 group-hover:text-blue-500 transition-colors" />
          <span>{formatDateLabel()}</span>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-500" />
      </button>

      {isOpen && (
        <div
          className={`absolute top-full mt-2 ${
            align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left"
          } z-50 w-72 bg-white dark:bg-[#0f172a]/95 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 animate-in fade-in zoom-in duration-200`}
        >
          {/* Calendar Header */}
          <div className="flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
              {format(currentMonth, "MMMM yyyy")}
            </div>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Week Days */}
          <div className="grid grid-cols-7 mb-2">
            {weekDays.map((day) => (
              <div key={day} className="text-center text-[10px] font-bold text-zinc-400 uppercase">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-y-1">
            {days.map((day, i) => {
              if (!day) {
                return <div key={`empty-${i}`} className="h-8" />;
              }

              const isSelectedStart = selectingStart && isSameDay(day, selectingStart);
              const isSelectedEnd = selectingEnd && isSameDay(day, selectingEnd);
              const isSelected = Boolean(isSelectedStart || isSelectedEnd);

              const isInRange = Boolean(
                normalizedInterval && isWithinInterval(startOfDay(day), normalizedInterval)
              );

              const isToday = isSameDay(day, new Date());

              return (
                <button
                  type="button"
                  key={day.toISOString()}
                  onClick={() => onDateClick(day)}
                  className={`
                    h-8 w-full flex items-center justify-center text-xs font-semibold rounded-md transition-all relative
                    ${isSelected ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 z-10" : ""}
                    ${isInRange && !isSelected ? "bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 rounded-none" : ""}
                    ${!isSelected && !isInRange ? "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300" : ""}
                    ${isToday && !isSelected ? "text-blue-600 dark:text-blue-400 font-semibold" : ""}
                    ${isSelectedStart && selectingEnd ? "rounded-r-none" : ""}
                    ${isSelectedEnd && selectingStart ? "rounded-l-none" : ""}
                  `}
                >
                  {format(day, "d")}
                  {isToday && !isSelected && (
                    <span className="absolute bottom-1 w-1 h-1 bg-blue-500 rounded-full" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Presets */}
          <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const today = format(new Date(), "yyyy-MM-dd");
                onDateChange(today, today);
                setIsOpen(false);
              }}
              className={`${
                isSingle ? "col-span-2" : ""
              } px-2 py-1.5 rounded-lg text-xs font-semibold bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-800/50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors`}
            >
              Today
            </button>
            {!isSingle && (
              <button
                type="button"
                onClick={() => {
                  const start = format(startOfMonth(new Date()), "yyyy-MM-dd");
                  const end = format(endOfMonth(new Date()), "yyyy-MM-dd");
                  onDateChange(start, end);
                  setIsOpen(false);
                }}
                className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-800/50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors"
              >
                This Month
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
