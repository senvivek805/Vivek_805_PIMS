"use client";

import { useEffect, useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { NeoCard, NeoButton, NeoIconBox } from "@/components/neumorphism";
import { UserCheck, Loader2, Save, ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react";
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

export default function AttendancePage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedEmp, setSelectedEmp] = useState<string>("");
  const [currentDate, setCurrentDate] = useState(new Date());
  
  const [attendanceData, setAttendanceData] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // 1. Load Employees List
  useEffect(() => {
    async function loadEmployees() {
      try {
        const res = await fetchWithCsrf<any>(`${API_BASE_URL}/employees/?format=json`);
        const emps = res.results || res || [];
        setEmployees(emps);
        if (emps.length > 0) {
          setSelectedEmp(emps[0].id.toString());
        }
      } catch (err) {
        console.error("Failed to load employees", err);
      }
    }
    loadEmployees();
  }, []);

  // 2. Load Attendance for selected Employee & Month
  useEffect(() => {
    if (!selectedEmp) return;
    
    async function loadAttendance() {
      setLoading(true);
      try {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth() + 1;
        const res = await fetchWithCsrf<any>(`${API_BASE_URL}/attendance/?employee=${selectedEmp}&year=${year}&month=${month}&format=json`);
        const records = res.results || res || [];
        
        const dataMap: Record<string, string> = {};
        records.forEach((rec: any) => {
          dataMap[rec.date] = rec.status;
        });

        // Auto-fill weekends as holiday
        const daysInMonth = new Date(year, month, 0).getDate();
        for (let i = 1; i <= daysInMonth; i++) {
          const dayStr = i.toString().padStart(2, "0");
          const monthStr = month.toString().padStart(2, "0");
          const dStr = `${year}-${monthStr}-${dayStr}`;
          const d = new Date(year, month - 1, i);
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
    loadAttendance();
  }, [selectedEmp, currentDate]);

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  const handleStatusChange = (dateStr: string, status: string) => {
    setAttendanceData(prev => ({ ...prev, [dateStr]: status }));
  };

  const handleSave = async () => {
    if (!selectedEmp) return;
    setSaving(true);
    try {
      const payload = {
        employee_id: selectedEmp,
        year: currentDate.getFullYear(),
        month: currentDate.getMonth() + 1,
        records: attendanceData
      };
      
      await fetchWithCsrf(`${API_BASE_URL}/attendance/bulk/?format=json`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      alert("Attendance saved successfully! Leave balances have been updated.");
    } catch (err) {
      console.error(err);
      alert("Failed to save attendance.");
    } finally {
      setSaving(false);
    }
  };

  // Generate days array for the selected month
  const days = [];
  for (let i = 1; i <= daysInMonth; i++) {
    const dayStr = i.toString().padStart(2, "0");
    const monthStr = (currentDate.getMonth() + 1).toString().padStart(2, "0");
    const dateStr = `${currentDate.getFullYear()}-${monthStr}-${dayStr}`;
    
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth(), i);
    const dayOfWeek = d.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6; // Sunday or Saturday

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
        <NeoCard className="p-4 flex flex-wrap items-center gap-6">
          <div className="flex-1 min-w-[250px]">
            <label className="block text-xs font-bold text-slate-500 mb-1">Select Employee</label>
            <select 
              className="w-full h-11 px-4 rounded-xl bg-[#e0e5ec] text-slate-800 font-medium border-none outline-none focus:ring-2 focus:ring-blue-500"
              style={{ boxShadow: "inset 4px 4px 8px #b8bcc2, inset -4px -4px 8px #ffffff" }}
              value={selectedEmp}
              onChange={(e) => setSelectedEmp(e.target.value)}
            >
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.employee_code})</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-4 bg-[#e0e5ec] p-2 rounded-xl" style={{ boxShadow: "4px 4px 8px #b8bcc2, -4px -4px 8px #ffffff" }}>
            <button onClick={handlePrevMonth} className="p-2 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 font-bold text-slate-700 min-w-[140px] justify-center">
              <CalendarIcon className="h-4 w-4 text-blue-500" />
              {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
            </div>
            <button onClick={handleNextMonth} className="p-2 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </NeoCard>

        {/* Attendance Grid */}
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
                  className={`flex items-center justify-between p-3 rounded-xl border border-white/40 transition-colors ${isWeekend ? 'bg-red-50/50' : 'bg-white/30'}`}
                >
                  <div className="flex flex-col">
                    <span className={`text-sm font-bold ${isWeekend ? 'text-red-500' : 'text-slate-700'}`}>{day}</span>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">
                      {new Date(dateStr).toLocaleDateString('en-US', { weekday: 'short' })}
                    </span>
                  </div>
                  
                  <select
                    disabled={isWeekend}
                    className={`h-9 px-2 rounded-lg text-xs font-semibold border-none outline-none focus:ring-2 focus:ring-blue-400 ${
                      isWeekend ? 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-70' :
                      attendanceData[dateStr] === 'present' ? 'bg-green-100 text-green-700' :
                      attendanceData[dateStr] === 'absent' ? 'bg-red-100 text-red-700' :
                      attendanceData[dateStr] === 'half_day' ? 'bg-yellow-100 text-yellow-700' :
                      attendanceData[dateStr] === 'cl' ? 'bg-orange-100 text-orange-700' :
                      attendanceData[dateStr] === 'el' ? 'bg-indigo-100 text-indigo-700' :
                      attendanceData[dateStr] === 'lwp' ? 'bg-rose-100 text-rose-700' :
                      attendanceData[dateStr] === 'leave' ? 'bg-purple-100 text-purple-700' :
                      'bg-slate-200/50 text-slate-600'
                    }`}
                    value={isWeekend ? "holiday" : (attendanceData[dateStr] || "")}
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