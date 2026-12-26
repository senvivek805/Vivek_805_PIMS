"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import AppLayout from "@/components/layout/AppLayout";
import { NeoCard, NeoButton, NeoIconBox, NeoInput } from "@/components/neumorphism";
import {
  ArrowLeft,
  Save,
  IndianRupee,
  Loader2,
  AlertCircle,
  History,
  Check,
} from "lucide-react";
import {
  getFundReceipt,
  updateFundReceipt,
  getCarryForwardBalance,
  FUND_TYPE_LABELS,
  type CarryForwardBalance,
  type FundType,
} from "@/lib/api/funds";
import { getProjects, type Project } from "@/lib/api/projects";

export default function EditFundReceiptPage() {
  const params = useParams();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);

  // Form fields
  const [project, setProject] = useState("");
  const [receiptRef, setReceiptRef] = useState("");
  const [amount, setAmount] = useState("");
  const [receiptDate, setReceiptDate] = useState("");
  const [financialYear, setFinancialYear] = useState("2026-27");
  const [fundType, setFundType] = useState<FundType>("grant");
  const [remarks, setRemarks] = useState("");

  // Carry Forward states
  const [isCarryForward, setIsCarryForward] = useState(false);
  const [sourceFy, setSourceFy] = useState("");
  const [cfBalance, setCfBalance] = useState<CarryForwardBalance | null>(null);
  const [cfLoading, setCfLoading] = useState(false);
  const [carryForwardAmount, setCarryForwardAmount] = useState("");

  const fyOptions = [
    "2022-23",
    "2023-24",
    "2024-25",
    "2025-26",
    "2026-27",
    "2027-28",
    "2028-29",
    "2029-30",
  ];

  const normalFundTypes = Object.entries(FUND_TYPE_LABELS).filter(
    ([key]) => key !== "carry_forward"
  );

  // Total = New + Carry Forward
  const totalAmount =
    (parseFloat(amount) || 0) + (parseFloat(carryForwardAmount) || 0);

  // ============================================
  // LOAD RECEIPT + PROJECTS
  // ============================================

  useEffect(() => {
    async function loadData() {
      try {
        const [receiptRes, projectsRes] = await Promise.all([
          getFundReceipt(Number(params.id)),
          getProjects(),
        ]);

        setProjects(projectsRes.results || []);

        setProject(String(receiptRes.project || ""));
        setReceiptRef(receiptRes.receipt_reference_no || "");
        setAmount(String(receiptRes.amount_received || ""));
        setReceiptDate(receiptRes.receipt_date || "");
        setFinancialYear(receiptRes.financial_year || "2026-27");
        setRemarks(receiptRes.remarks || "");

        // Carry Forward detect
        const cfAmt = parseFloat(String(receiptRes.carry_forward_amount || 0)) || 0;
        const isCF = receiptRes.fund_type === "carry_forward" || cfAmt > 0;

        if (isCF) {
          setIsCarryForward(true);
          setSourceFy(receiptRes.source_financial_year || "");
          setCarryForwardAmount(String(cfAmt || ""));
        } else {
          setFundType((receiptRes.fund_type || "grant") as FundType);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load data");
      } finally {
        setLoading(false);
      }
    }
    if (params.id) loadData();
  }, [params.id]);

  // ============================================
  // CARRY FORWARD BALANCE FETCH
  // ============================================

  useEffect(() => {
    async function fetchCarryForwardBalance() {
      if (!isCarryForward || !project || !sourceFy) {
        setCfBalance(null);
        return;
      }

      setCfLoading(true);
      try {
        const balance = await getCarryForwardBalance(Number(project), sourceFy);
        setCfBalance(balance);
      } catch (err: any) {
        console.error("Carry forward balance fetch failed:", err);
        setCfBalance(null);
      } finally {
        setCfLoading(false);
      }
    }

    fetchCarryForwardBalance();
  }, [isCarryForward, project, sourceFy]);

  // ============================================
  // SUBMIT
  // ============================================

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    if (isCarryForward && !sourceFy) {
      setError("Please select Source Financial Year for Carry Forward.");
      setSaving(false);
      return;
    }

    try {
      await updateFundReceipt(Number(params.id), {
        project: Number(project),
        receipt_reference_no: receiptRef,
        amount_received: Number(amount),
        carry_forward_amount: isCarryForward
          ? Number(carryForwardAmount) || 0
          : 0,
        receipt_date: receiptDate,
        financial_year: financialYear,
        fund_type: isCarryForward ? "carry_forward" : fundType,
        source_financial_year: isCarryForward ? sourceFy : undefined,
        remarks: remarks,
      });
      router.push(`/funds/${params.id}`);
    } catch (err: any) {
      setError(err.message || "Failed to update receipt");
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex justify-center py-20">
          <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto space-y-6 pb-10">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link href={`/funds/${params.id}`}>
            <NeoButton variant="secondary" size="md" icon={<ArrowLeft className="h-4 w-4" />}>
              Back
            </NeoButton>
          </Link>
          <div className="flex items-center gap-3">
            <NeoIconBox size="lg" color="text-amber-600">
              <IndianRupee className="h-6 w-6" />
            </NeoIconBox>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Edit Fund Receipt</h1>
              <p className="text-sm text-slate-500">Update receipt details</p>
            </div>
          </div>
        </div>

        {error && (
          <NeoCard padding="sm">
            <div className="flex items-center gap-3 text-red-600">
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          </NeoCard>
        )}

        {/* Form */}
        <NeoCard padding="lg">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Project + Reference */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700 ml-1">
                  Project *
                </label>
                <select
                  required
                  value={project}
                  onChange={(e) => setProject(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl bg-[#e0e5ec] text-sm text-slate-700 border-0 outline-none font-medium"
                  style={{ boxShadow: "inset 3px 3px 6px #b8bcc2, inset -3px -3px 6px #ffffff" }}
                >
                  <option value="">Select Project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} - {p.project_name}
                    </option>
                  ))}
                </select>
              </div>

              <NeoInput
                label="Reference No *"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                required
              />
            </div>

            {/* Date + FY + Fund Type */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <NeoInput
                label="Receipt Date *"
                type="date"
                value={receiptDate}
                onChange={(e) => setReceiptDate(e.target.value)}
                required
              />

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700 ml-1">
                  Financial Year *
                </label>
                <select
                  required
                  value={financialYear}
                  onChange={(e) => setFinancialYear(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl bg-[#e0e5ec] text-sm text-slate-700 border-0 outline-none font-medium"
                  style={{ boxShadow: "inset 3px 3px 6px #b8bcc2, inset -3px -3px 6px #ffffff" }}
                >
                  {fyOptions.map((fy) => (
                    <option key={fy} value={fy}>{fy}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700 ml-1">
                  Fund Type *
                </label>
                <select
                  required
                  value={fundType}
                  onChange={(e) => setFundType(e.target.value as FundType)}
                  className="w-full h-11 px-4 rounded-xl bg-[#e0e5ec] text-sm text-slate-700 border-0 outline-none font-medium"
                  style={{ boxShadow: "inset 3px 3px 6px #b8bcc2, inset -3px -3px 6px #ffffff" }}
                  disabled={isCarryForward}
                >
                  {normalFundTypes.map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
                {isCarryForward && (
                  <p className="text-[10px] text-amber-700 pl-2">
                    Carry Forward mode active — Fund Type is locked
                  </p>
                )}
              </div>
            </div>

            {/* Carry Forward Checkbox */}
            <div>
              <label
                className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-colors ${
                  isCarryForward
                    ? "bg-amber-50 border border-amber-300"
                    : "bg-slate-50 border border-slate-200 hover:border-amber-200"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isCarryForward}
                  onChange={(e) => {
                    setIsCarryForward(e.target.checked);
                    if (!e.target.checked) {
                      setSourceFy("");
                      setCfBalance(null);
                      setCarryForwardAmount("");
                    }
                  }}
                  className="h-5 w-5 rounded accent-amber-600 cursor-pointer"
                />
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <History className="h-4 w-4 text-amber-600" />
                    Did this project have an unspent balance from a previous financial year?
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Check → select Source FY → unspent balance will be shown below
                  </p>
                </div>
                {isCarryForward && <Check className="h-5 w-5 text-amber-600" />}
              </label>
            </div>

            {/* Source FY */}
            {isCarryForward && (
              <div className="space-y-1.5 p-3 rounded-xl bg-amber-50 border border-amber-200">
                <label className="text-amber-800 font-bold text-xs pl-2 flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" />
                  Source Financial Year * (year of the unspent balance)
                </label>
                <select
                  value={sourceFy}
                  onChange={(e) => setSourceFy(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl bg-white text-sm text-slate-700 border border-amber-300 outline-none"
                >
                  <option value="">Select Year</option>
                  {fyOptions.map((fy) => (
                    <option key={fy} value={fy}>{fy}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Loading */}
            {isCarryForward && cfLoading && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-600 font-medium">
                  ⏳ Calculating unspent balance...
                </p>
              </div>
            )}

            {/* Breakdown */}
            {isCarryForward && cfBalance && !cfLoading && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                <p className="text-xs text-emerald-900 font-bold uppercase tracking-wide">
                  Source FY Balance Breakdown
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Received:</span>
                    <span className="font-semibold text-slate-800">
                      ₹{cfBalance.total_received.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Spent:</span>
                    <span className="font-semibold text-red-700">
                      ₹{cfBalance.total_spent.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Unspent:</span>
                    <span className="font-semibold text-blue-700">
                      ₹{cfBalance.unspent_balance.toLocaleString("en-IN")}
                    </span>
                  </div>
                  {cfBalance.already_carried_forward > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Already Carried:</span>
                      <span className="font-semibold text-amber-700">
                        ₹{cfBalance.already_carried_forward.toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}
                </div>
                <div className="pt-2 border-t border-emerald-200 flex justify-between items-center">
                  <span className="text-xs font-bold text-emerald-900">
                    Available to Carry Forward:
                  </span>
                  <span className="text-lg font-bold text-emerald-700">
                    ₹{cfBalance.available_to_carry_forward.toLocaleString("en-IN")}
                  </span>
                </div>

                {/* ✅ Head-wise breakdown from Source FY */}
                {cfBalance.head_wise && cfBalance.head_wise.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-emerald-200">
                    <p className="text-[10px] font-bold text-emerald-900 uppercase mb-2">
                      Source FY Head-wise Breakdown
                    </p>
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {cfBalance.head_wise.map((h) => (
                        <div
                          key={h.budget_head}
                          className="flex justify-between items-center text-[10px] py-1.5 px-2 rounded bg-white/60"
                        >
                          <div className="flex-1 min-w-0">
                            <span className="font-semibold text-slate-700 truncate">
                              {h.budget_head_name}
                            </span>
                            <span className="text-slate-400 ml-1">
                              ({h.budget_head_code})
                            </span>
                          </div>
                          <div className="text-right flex-shrink-0 ml-2">
                            <span className="text-slate-600">
                              ₹{h.allocated.toLocaleString("en-IN")}
                            </span>
                            {h.spent > 0 && (
                              <span className="text-red-600 ml-1">
                                - ₹{h.spent.toLocaleString("en-IN")}
                              </span>
                            )}
                            <span className="font-bold text-emerald-700 ml-2">
                              = ₹{h.balance.toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Carry Forward Amount */}
            {isCarryForward && (
              <div>
                <NeoInput
                  label="Carry Forward Amount (₹) — from previous FY"
                  type="number"
                  step="0.01"
                  value={carryForwardAmount}
                  onChange={(e) => setCarryForwardAmount(e.target.value)}
                />
                {cfBalance && (
                  <p className="text-[10px] text-emerald-700 pl-2 mt-1">
                    Suggested: ₹{cfBalance.available_to_carry_forward.toLocaleString("en-IN")} (editable)
                  </p>
                )}
              </div>
            )}

            {/* New Amount */}
            <NeoInput
              label={
                isCarryForward
                  ? "New Amount Received (₹) * — fresh receipt for this FY"
                  : "Amount Received (₹) *"
              }
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />

            {/* TOTAL BOX */}
            {isCarryForward && (
              <div className="p-4 rounded-xl bg-indigo-50 border-2 border-indigo-300">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs font-bold text-indigo-900 uppercase tracking-wide">
                      Total Amount (Carry Forward + New)
                    </p>
                    <p className="text-[10px] text-indigo-700 mt-0.5">
                      ₹{(parseFloat(carryForwardAmount) || 0).toLocaleString("en-IN")}
                      {" + "}
                      ₹{(parseFloat(amount) || 0).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <p className="text-2xl font-bold text-indigo-800">
                    ₹{totalAmount.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
            )}

            {/* Remarks */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700 ml-1">Remarks</label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full p-4 rounded-xl bg-[#e0e5ec] text-sm text-slate-700 border-0 outline-none font-medium resize-none"
                style={{ boxShadow: "inset 3px 3px 6px #b8bcc2, inset -3px -3px 6px #ffffff" }}
              />
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-200">
              <NeoButton
                type="submit"
                variant="primary"
                icon={<Save className="h-4 w-4" />}
                disabled={saving}
              >
                {saving ? "Updating..." : "Update Receipt"}
              </NeoButton>
            </div>
          </form>
        </NeoCard>
      </div>
    </AppLayout>
  );
}