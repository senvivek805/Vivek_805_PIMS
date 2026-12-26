"use client";

import { useEffect, useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { NeoCard, NeoButton, NeoIconBox } from "@/components/neumorphism";
import { UserCheck, Loader2, Save } from "lucide-react";
import { fetchWithCsrf } from "@/lib/api/csrf";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

const STATUS_OPTIONS = [
  { value: "", label: "Not Marked" },
  { value: "present", label: "Present (P)" },
  { value: "wfh", label: "WFH" },
  { value: "half_day", label: "Half Day (HD)" },
  { value: "cl", label: "Casual Leave (CL)" },
  { value: "el", label: "Earned Leave (EL)" },
  { value: "lwp", label: "Leave Without Pay (LWP)" },
  { value: "leave", label: "Other Leave (L)" },
  { value: "absent", label: "Absent (A)" },
  { value: "holiday", label: "Holiday (H)" },
];

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const YEARS = Array.from({ length: 16 }, (_, i) => 2020 + i);

// Helper: normalize any date string to YYYY-MM-DD
function normalizeDate(raw: any): string {
  if (!raw) return "";
  const s = String(raw).trim();

  if (s.includes("T")) return s.split("T")[0];

  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [dd, mm, yyyy] = s.split("/");
    return `${yyyy}-${mm}-${dd}`;
  }

  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) {
    const [dd, mm, yyyy] = s.split("-");
    return `${yyyy}-${mm}-${dd}`;
  }

  try {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    }
  } catch (e) {}

  return "";
}

// Helper: saare pages fetch karo (pagination fix)
async function fetchAllAttendancePages(url: string): Promise<any[]> {
  let allRecords: any[] = [];
  let nextUrl: string | null = url;
  let safety = 0;

  while (nextUrl && safety < 20) {
    const res: any = await fetchWithCsrf<any>(nextUrl);
    const records = res.results || res || [];
    allRecords = allRecords.concat(records);
    nextUrl = res.next || null;
    safety++;
  }

  return allRecords;
}

export default function AttendancePage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedEmp, setSelectedEmp] = useState<string>("");

  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());

  const [attendanceData, setAttendanceData] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // 1. Load Employees
  useEffect(() => {
    async function loadEmployees() {
      try {
        const res = await fetchWithCsrf<any>(`${API_BASE_URL}/employees/?format=json`);
        const emps = res.results || res || [];
        setEmployees(emps);
        if (emps.length > 0) setSelectedEmp(emps[0].id.toString());
      } catch (err) {
        console.error("Failed to load employees", err);
      }
    }
    loadEmployees();
  }, []);

  // 2. Load Attendance when emp/month/year changes
  useEffect(() => {
    if (!selectedEmp) return;
    loadAttendance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEmp, selectedMonth, selectedYear]);

  async function loadAttendance() {
    if (!selectedEmp) return;
    setLoading(true);
    try {
      // page_size=100 + all pages loop — taaki 30 din ke saare records aayein
      const baseUrl = `${API_BASE_URL}/attendance/?employee=${selectedEmp}&year=${selectedYear}&month=${selectedMonth}&page_size=100&format=json`;
      const records = await fetchAllAttendancePages(baseUrl);

      const dataMap: Record<string, string> = {};

      records.forEach((rec: any) => {
        const key = normalizeDate(rec.date);
        if (key) dataMap[key] = rec.status;
      });

      // Weekends auto holiday (sirf UI ke liye)
      const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
      for (let i = 1; i <= daysInMonth; i++) {
        const dayStr = i.toString().padStart(2, "0");
        const monthStr = selectedMonth.toString().padStart(2, "0");
        const dStr = `${selectedYear}-${monthStr}-${dayStr}`;
        const d = new Date(selectedYear, selectedMonth - 1, i);
        if ((d.getDay() === 0 || d.getDay() === 6) && !dataMap[dStr]) {
          dataMap[dStr] = "holiday";
        }
      }

      setAttendanceData(dataMap);
    } catch (err) {
      console.error("Failed to load attendance", err);
    } finally {
      setLoading(false);
    }
  }

  const handleStatusChange = (dateStr: string, status: string) => {
    setAttendanceData(prev => ({ ...prev, [dateStr]: status }));
  };

  // 3. Save + reload
  const handleSave = async () => {
    if (!selectedEmp) return;
    setSaving(true);
    try {
      const cleanRecords: Record<string, string> = {};
      Object.entries(attendanceData).forEach(([date, status]) => {
        if (status && status !== "") {
          cleanRecords[date] = status;
        }
      });

      const payload = {
        employee_id: selectedEmp,
        year: selectedYear,
        month: selectedMonth,
        records: cleanRecords,
      };

      const res = await fetchWithCsrf<any>(
        `${API_BASE_URL}/attendance/bulk/?format=json`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      console.log("Bulk save response:", res);

      // Fresh reload from DB
      await loadAttendance();

      alert("Attendance saved successfully! Leave balances have been updated.");
    } catch (err: any) {
      console.error("Save error:", err);
      alert("Failed to save attendance: " + (err.message || "Unknown error"));
    } finally {
      setSaving(false);
    }
  };

  // Days list
  const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
  const days = [];
  for (let i = 1; i <= daysInMonth; i++) {
    const dayStr = i.toString().padStart(2, "0");
    const monthStr = selectedMonth.toString().padStart(2, "0");
    const dateStr = `${selectedYear}-${monthStr}-${dayStr}`;

    const d = new Date(selectedYear, selectedMonth - 1, i);
    const dayOfWeek = d.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    days.push({ day: i, dateStr, isWeekend });
  }

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto space-y-6 pb-20">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <NeoIconBox size="lg" color="text-emerald-600">
              <UserCheck className="h-6 w-6" />
            </NeoIconBox>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Monthly Attendance</h1>
              <p className="text-sm text-slate-500">Mark and track daily attendance</p>
            </div>
          </div>
          <NeoButton
            variant="primary"
            onClick={handleSave}
            disabled={saving || !selectedEmp}
            icon={saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          >
            {saving ? "Saving..." : "Save Attendance"}
          </NeoButton>
        </div>

        {/* Controls */}
        <NeoCard className="p-4 flex flex-wrap items-center gap-4">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-bold text-slate-500 mb-1">Select Employee</label>
            <select
              className="w-full h-11 px-4 rounded-xl bg-[#e0e5ec] text-slate-800 font-medium border-none outline-none focus:ring-2 focus:ring-blue-500"
              style={{ boxShadow: "inset 4px 4px 8px #b8bcc2, inset -4px -4px 8px #ffffff" }}
              value={selectedEmp}
              onChange={(e) => setSelectedEmp(e.target.value)}
            >
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.employee_code})
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[160px]">
            <label className="block text-xs font-bold text-slate-500 mb-1">Month</label>
            <select
              className="w-full h-11 px-4 rounded-xl bg-[#e0e5ec] text-slate-800 font-medium border-none outline-none focus:ring-2 focus:ring-blue-500"
              style={{ boxShadow: "inset 4px 4px 8px #b8bcc2, inset -4px -4px 8px #ffffff" }}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={idx + 1} value={idx + 1}>{m}</option>
              ))}
            </select>
          </div>

          <div className="min-w-[120px]">
            <label className="block text-xs font-bold text-slate-500 mb-1">Year</label>
            <select
              className="w-full h-11 px-4 rounded-xl bg-[#e0e5ec] text-slate-800 font-medium border-none outline-none focus:ring-2 focus:ring-blue-500"
              style={{ boxShadow: "inset 4px 4px 8px #b8bcc2, inset -4px -4px 8px #ffffff" }}
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
            >
              {YEARS.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </NeoCard>

        {/* Grid */}
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-10 w-10 animate-spin text-emerald-600" />
          </div>
        ) : (
          <NeoCard className="p-6">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {days.map(({ day, dateStr, isWeekend }) => (
                <div
                  key={dateStr}
                  className={`flex items-center justify-between p-3 rounded-xl border border-white/40 transition-colors ${
                    isWeekend ? "bg-red-50/50" : "bg-white/30"
                  }`}
                >
                  <div className="flex flex-col">
                    <span className={`text-sm font-bold ${isWeekend ? "text-red-500" : "text-slate-700"}`}>
                      {day}
                    </span>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">
                      {new Date(dateStr).toLocaleDateString("en-US", { weekday: "short" })}
                    </span>
                  </div>

                  <select
                    disabled={isWeekend}
                    className={`h-9 px-2 rounded-lg text-xs font-semibold border-none outline-none focus:ring-2 focus:ring-blue-400 ${
                      isWeekend
                        ? "bg-slate-300 text-slate-500 cursor-not-allowed opacity-70"
                        : attendanceData[dateStr] === "present"
                        ? "bg-green-100 text-green-700"
                        : attendanceData[dateStr] === "absent"
                        ? "bg-red-100 text-red-700"
                        : attendanceData[dateStr] === "half_day"
                        ? "bg-yellow-100 text-yellow-700"
                        : attendanceData[dateStr] === "cl"
                        ? "bg-orange-100 text-orange-700"
                        : attendanceData[dateStr] === "el"
                        ? "bg-indigo-100 text-indigo-700"
                        : attendanceData[dateStr] === "lwp"
                        ? "bg-rose-100 text-rose-700"
                        : attendanceData[dateStr] === "leave"
                        ? "bg-purple-100 text-purple-700"
                        : "bg-slate-200/50 text-slate-600"
                    }`}
                    value={isWeekend ? "holiday" : attendanceData[dateStr] || ""}
                    onChange={(e) => handleStatusChange(dateStr, e.target.value)}
                  >
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </NeoCard>
        )}
      </div>
    </AppLayout>
  );
}