"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import AppLayout from "@/components/layout/AppLayout";
import { NeoCard, NeoButton, NeoIconBox } from "@/components/neumorphism";
import { ArrowLeft, Printer, Loader2, FileCheck } from "lucide-react";
import { getProjects, type Project } from "@/lib/api/projects";
import {
  getProjectUCData,
  formatCurrency,
  type UCDataResponse,
  type UCHeadData,
} from "@/lib/api/funds";

export default function UtilizationCertificatePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedFY, setSelectedFY] = useState<string>("");
  const [ucData, setUcData] = useState<UCDataResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [fetchingUC, setFetchingUC] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProjects() {
      try {
        const res = await getProjects();
        setProjects(res.results || []);
        if (res.results && res.results.length > 0) {
          setSelectedProjectId(String(res.results[0].id));
        } else {
          setLoading(false);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load projects");
        setLoading(false);
      }
    }
    loadProjects();
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;

    async function loadUC() {
      setFetchingUC(true);
      setError("");
      try {
        const data = await getProjectUCData(
          Number(selectedProjectId),
          selectedFY || undefined
        );
        setUcData(data);
        if (!selectedFY && data.selected_fy) {
          setSelectedFY(data.selected_fy);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load UC data");
        setUcData(null);
      } finally {
        setFetchingUC(false);
        setLoading(false);
      }
    }
    loadUC();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId, selectedFY]);

  const handlePrint = () => window.print();

  if (loading) {
    return (
      <AppLayout>
        <div className="flex justify-center py-20">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        </div>
      </AppLayout>
    );
  }

  const recurringHeads =
    ucData?.heads.filter((h) => h.category === "Recurring") || [];
  const nonRecurringHeads =
    ucData?.heads.filter((h) => h.category === "Non-Recurring") || [];
  const fyColumns = ucData?.fys || [];

  // ✅ Balance = Total Fund (selected FY) - selected FY's expenditure
  const getBalance = (head: UCHeadData) => {
    const selFyData = head.fy_data.find((f) => f.fy === selectedFY);
    const selExp = selFyData?.spent || 0;
    return head.total_fund - selExp;
  };

  return (
    <AppLayout>
      <div className="max-w-[1600px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-4">
            <Link href="/reports">
              <NeoButton
                variant="secondary"
                size="md"
                icon={<ArrowLeft className="h-4 w-4" />}
              >
                Back
              </NeoButton>
            </Link>
            <div className="flex items-center gap-3">
              <NeoIconBox size="lg" color="text-emerald-600">
                <FileCheck className="h-6 w-6" />
              </NeoIconBox>
              <div>
                <h1 className="text-2xl font-bold text-slate-800">
                  Utilization Certificate (UC)
                </h1>
                <p className="text-sm text-slate-500">
                  Year-wise Statement of Expenditure
                </p>
              </div>
            </div>
          </div>
          <NeoButton
            variant="primary"
            onClick={handlePrint}
            icon={<Printer className="h-4 w-4" />}
          >
            Print UC
          </NeoButton>
        </div>

        {/* Filters */}
        <NeoCard padding="sm" className="print:hidden">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 flex-1 min-w-[250px]">
              <label className="text-sm font-bold text-slate-700 whitespace-nowrap">
                Project:
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full h-11 px-4 rounded-xl bg-[#e0e5ec] text-sm text-slate-700 border-0 outline-none font-medium"
                style={{
                  boxShadow:
                    "inset 3px 3px 6px #b8bcc2, inset -3px -3px 6px #ffffff",
                }}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} - {p.project_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm font-bold text-slate-700 whitespace-nowrap">
                FY:
              </label>
              <select
                value={selectedFY}
                onChange={(e) => setSelectedFY(e.target.value)}
                className="h-11 px-4 rounded-xl bg-[#e0e5ec] text-sm text-slate-700 border-0 outline-none font-medium"
                style={{
                  boxShadow:
                    "inset 3px 3px 6px #b8bcc2, inset -3px -3px 6px #ffffff",
                }}
              >
                {ucData?.fys.map((fy) => (
                  <option key={fy} value={fy}>
                    FY {fy}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </NeoCard>

        {error && (
          <NeoCard className="print:hidden">
            <p className="text-red-600">{error}</p>
          </NeoCard>
        )}

        {fetchingUC ? (
          <div className="flex justify-center py-20 print:hidden">
            <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
          </div>
        ) : ucData ? (
          <div className="bg-white p-6 shadow-xl print:shadow-none text-black font-sans text-[10px]">
            {/* Title */}
            <div className="text-center mb-4">
              <h2 className="text-sm font-bold uppercase tracking-widest">
                Request for Annual Installment with Utilization Statement of
                Expenditure
              </h2>
              <p className="text-xs mt-1">FY {selectedFY}</p>
            </div>

            {/* Project Info */}
            <div className="mb-4 space-y-0.5">
              <p>
                <strong>1. Name of the PI:</strong> {ucData.project.pi}
              </p>
              <p>
                <strong>2. Project Code & Name:</strong> {ucData.project.code} -{" "}
                {ucData.project.name}
              </p>
              <p>
                <strong>3. Funding Agency:</strong> {ucData.project.agency}
              </p>
              <p>
                <strong>4. Date:</strong>{" "}
                {new Date().toLocaleDateString("en-GB")}
              </p>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-black text-center text-[9px]">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="border border-black p-1" rowSpan={2}>
                      SR. No.
                    </th>
                    <th className="border border-black p-1" rowSpan={2}>
                      Sanctioned Budget Heads
                    </th>
                    <th className="border border-black p-1" rowSpan={2}>
                      Total Sanctioned Fund
                    </th>
                    <th className="border border-black p-1" rowSpan={2}>
                      Received Fund During the Year
                    </th>
                    <th className="border border-black p-1" rowSpan={2}>
                      Carry Forward
                    </th>
                    <th className="border border-black p-1" rowSpan={2}>
                      Total Fund During the Year
                    </th>
                    <th
                      className="border border-black p-1"
                      colSpan={fyColumns.length}
                    >
                      Expenditure Incurred
                    </th>
                    <th className="border border-black p-1" rowSpan={2}>
                      Total Expenditure
                    </th>
                    <th className="border border-black p-1" rowSpan={2}>
                      Balance Amount During the Year
                    </th>
                    <th className="border border-black p-1" rowSpan={2}>
                      Remarks
                    </th>
                  </tr>
                  <tr className="bg-gray-50">
                    {fyColumns.map((fy) => (
                      <th key={fy} className="border border-black p-1">
                        {fy}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {/* Recurring */}
                  {recurringHeads.length > 0 && (
                    <>
                      <tr className="bg-gray-200">
                        <td
                          className="border border-black p-1"
                          colSpan={6 + fyColumns.length + 3}
                        >
                          <strong>Recurring</strong>
                        </td>
                      </tr>
                      {recurringHeads.map((head, idx) => (
                        <tr key={head.head_id}>
                          <td className="border border-black p-1">
                            {idx + 1}
                          </td>
                          <td className="border border-black p-1 text-left">
                            {head.head_name}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.total_sanctioned || 0)}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.received_during_year)}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.carry_forward)}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.total_fund)}
                          </td>
                          {fyColumns.map((fy) => {
                            const fyData = head.fy_data.find(
                              (f) => f.fy === fy
                            );
                            return (
                              <td
                                key={fy}
                                className="border border-black p-1 text-right"
                              >
                                {formatCurrency(fyData?.spent || 0)}
                              </td>
                            );
                          })}
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.total_expenditure)}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(getBalance(head))}
                          </td>
                          <td className="border border-black p-1"></td>
                        </tr>
                      ))}
                      {/* Recurring Total */}
                      <tr className="bg-gray-100 font-bold">
                        <td className="border border-black p-1" colSpan={2}>
                          Recurring Total
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            recurringHeads.reduce(
                              (s, h) => s + (h.total_sanctioned || 0),
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            recurringHeads.reduce(
                              (s, h) => s + h.received_during_year,
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            recurringHeads.reduce(
                              (s, h) => s + h.carry_forward,
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            recurringHeads.reduce(
                              (s, h) => s + h.total_fund,
                              0
                            )
                          )}
                        </td>
                        {fyColumns.map((fy) => (
                          <td
                            key={fy}
                            className="border border-black p-1 text-right"
                          >
                            {formatCurrency(
                              recurringHeads.reduce((sum, h) => {
                                const fyData = h.fy_data.find(
                                  (f) => f.fy === fy
                                );
                                return sum + (fyData?.spent || 0);
                              }, 0)
                            )}
                          </td>
                        ))}
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            recurringHeads.reduce(
                              (s, h) => s + h.total_expenditure,
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            recurringHeads.reduce(
                              (s, h) => s + getBalance(h),
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1"></td>
                      </tr>
                    </>
                  )}

                  {/* Non-Recurring */}
                  {nonRecurringHeads.length > 0 && (
                    <>
                      <tr className="bg-gray-200">
                        <td
                          className="border border-black p-1"
                          colSpan={6 + fyColumns.length + 3}
                        >
                          <strong>Non-Recurring</strong>
                        </td>
                      </tr>
                      {nonRecurringHeads.map((head, idx) => (
                        <tr key={head.head_id}>
                          <td className="border border-black p-1">
                            {idx + 1}
                          </td>
                          <td className="border border-black p-1 text-left">
                            {head.head_name}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.total_sanctioned || 0)}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.received_during_year)}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.carry_forward)}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.total_fund)}
                          </td>
                          {fyColumns.map((fy) => {
                            const fyData = head.fy_data.find(
                              (f) => f.fy === fy
                            );
                            return (
                              <td
                                key={fy}
                                className="border border-black p-1 text-right"
                              >
                                {formatCurrency(fyData?.spent || 0)}
                              </td>
                            );
                          })}
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(head.total_expenditure)}
                          </td>
                          <td className="border border-black p-1 text-right">
                            {formatCurrency(getBalance(head))}
                          </td>
                          <td className="border border-black p-1"></td>
                        </tr>
                      ))}
                      {/* Non-Recurring Total */}
                      <tr className="bg-gray-100 font-bold">
                        <td className="border border-black p-1" colSpan={2}>
                          Non-Recurring Total
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            nonRecurringHeads.reduce(
                              (s, h) => s + (h.total_sanctioned || 0),
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            nonRecurringHeads.reduce(
                              (s, h) => s + h.received_during_year,
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            nonRecurringHeads.reduce(
                              (s, h) => s + h.carry_forward,
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            nonRecurringHeads.reduce(
                              (s, h) => s + h.total_fund,
                              0
                            )
                          )}
                        </td>
                        {fyColumns.map((fy) => (
                          <td
                            key={fy}
                            className="border border-black p-1 text-right"
                          >
                            {formatCurrency(
                              nonRecurringHeads.reduce((sum, h) => {
                                const fyData = h.fy_data.find(
                                  (f) => f.fy === fy
                                );
                                return sum + (fyData?.spent || 0);
                              }, 0)
                            )}
                          </td>
                        ))}
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            nonRecurringHeads.reduce(
                              (s, h) => s + h.total_expenditure,
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1 text-right">
                          {formatCurrency(
                            nonRecurringHeads.reduce(
                              (s, h) => s + getBalance(h),
                              0
                            )
                          )}
                        </td>
                        <td className="border border-black p-1"></td>
                      </tr>
                    </>
                  )}
                </tbody>

                {/* Grand Total */}
                <tfoot>
                  <tr className="bg-green-100 font-bold">
                    <td className="border border-black p-1" colSpan={2}>
                      Grand Total
                    </td>
                    <td className="border border-black p-1 text-right">
                      {formatCurrency(
                        ucData.heads.reduce(
                          (s, h) => s + (h.total_sanctioned || 0),
                          0
                        )
                      )}
                    </td>
                    <td className="border border-black p-1 text-right">
                      {formatCurrency(
                        ucData.heads.reduce(
                          (s, h) => s + h.received_during_year,
                          0
                        )
                      )}
                    </td>
                    <td className="border border-black p-1 text-right">
                      {formatCurrency(
                        ucData.heads.reduce((s, h) => s + h.carry_forward, 0)
                      )}
                    </td>
                    <td className="border border-black p-1 text-right">
                      {formatCurrency(
                        ucData.heads.reduce((s, h) => s + h.total_fund, 0)
                      )}
                    </td>
                    {fyColumns.map((fy) => (
                      <td
                        key={fy}
                        className="border border-black p-1 text-right"
                      >
                        {formatCurrency(
                          ucData.heads.reduce((sum, h) => {
                            const fyData = h.fy_data.find((f) => f.fy === fy);
                            return sum + (fyData?.spent || 0);
                          }, 0)
                        )}
                      </td>
                    ))}
                    <td className="border border-black p-1 text-right">
                      {formatCurrency(
                        ucData.heads.reduce(
                          (s, h) => s + h.total_expenditure,
                          0
                        )
                      )}
                    </td>
                    <td className="border border-black p-1 text-right">
                      {formatCurrency(
                        ucData.heads.reduce((s, h) => s + getBalance(h), 0)
                      )}
                    </td>
                    <td className="border border-black p-1"></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Signatures */}
            <div className="mt-20 flex justify-between px-10">
              <div className="text-center w-48">
                <div className="border-t border-black pt-2">
                  <p className="font-bold text-xs">Prepared By</p>
                  <p className="text-[10px]">Accounts Assistant</p>
                </div>
              </div>
              <div className="text-center w-48">
                <div className="border-t border-black pt-2">
                  <p className="font-bold text-xs">Finance Officer</p>
                  <p className="text-[10px]">IIT (BHU)</p>
                </div>
              </div>
              <div className="text-center w-48">
                <div className="border-t border-black pt-2">
                  <p className="font-bold text-xs">Registrar / Dean</p>
                  <p className="text-[10px]">IIT (BHU)</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <NeoCard>
            <p className="text-center py-10 text-slate-500">
              No data available for this project.
            </p>
          </NeoCard>
        )}
      </div>

      <style jsx global>{`
        @media print {
          body {
            background-color: white !important;
          }
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
        }
      `}</style>
    </AppLayout>
  );
}