"use client";

import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, X, FileSpreadsheet, CheckCircle2, AlertCircle } from "lucide-react";
import Papa from "papaparse";
import ExcelJS from "exceljs";

interface DataImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (data: Record<string, unknown>[]) => Promise<void>;
  title: string;
  expectedColumns?: string[];
}

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_IMPORT_ROWS = 5000;

function extractCellValue(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text;
    if ("result" in value && value.result !== undefined && value.result !== null) {
      return String(value.result);
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text || "").join("");
    }
  }
  return String(value);
}

export function DataImportModal({
  isOpen,
  onClose,
  onImport,
  title,
}: DataImportModalProps) {
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<Record<string, unknown>[]>([]);
  const [step, setStep] = useState<1 | 2>(1);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setFile(null);
    setParsedData([]);
    setStep(1);
    setIsImporting(false);
    setError(null);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  const processFile = async (selectedFile: File) => {
    setError(null);

    if (selectedFile.size > MAX_IMPORT_BYTES) {
      setError("File exceeds the 5 MB import limit.");
      return;
    }

    setFile(selectedFile);

    try {
      const extension = selectedFile.name.split(".").pop()?.toLowerCase();

      if (extension === "csv") {
        Papa.parse<Record<string, unknown>>(selectedFile, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => {
            const rows = (results.data || []).slice(0, MAX_IMPORT_ROWS);
            if (rows.length === 0) {
              setError("No data rows found in CSV file.");
              setFile(null);
              return;
            }
            setParsedData(rows);
            setStep(2);
          },
          error: (err) => {
            setError("Failed to parse CSV: " + err.message);
            setFile(null);
          },
        });
      } else if (extension === "xlsx") {
        const buffer = await selectedFile.arrayBuffer();
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer);
        const worksheet = workbook.worksheets[0];
        if (!worksheet) {
          setError("The uploaded workbook contains no worksheets.");
          setFile(null);
          return;
        }

        const headers: string[] = [];
        const rows: Record<string, unknown>[] = [];

        worksheet.eachRow((row, rowNumber) => {
          if (rows.length >= MAX_IMPORT_ROWS) return;
          if (rowNumber === 1) {
            row.eachCell({ includeEmpty: true }, (cell, colIndex) => {
              const name = extractCellValue(cell.value).trim();
              headers[colIndex] = name || `Column_${colIndex}`;
            });
            return;
          }

          const record: Record<string, unknown> = {};
          let hasAnyValue = false;
          for (let colIndex = 1; colIndex < headers.length; colIndex++) {
            const key = headers[colIndex];
            if (!key) continue;
            const val = extractCellValue(row.getCell(colIndex).value).trim();
            if (val !== "") hasAnyValue = true;
            record[key] = val;
          }
          if (hasAnyValue) {
            rows.push(record);
          }
        });

        if (rows.length === 0) {
          setError("No data rows found in Excel worksheet.");
          setFile(null);
          return;
        }

        setParsedData(rows);
        setStep(2);
      } else {
        setError("Unsupported file format. Please upload a .csv or .xlsx file.");
        setFile(null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown parsing error";
      setError("Error processing file: " + msg);
      setFile(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleConfirmImport = async () => {
    setIsImporting(true);
    setError(null);
    try {
      await onImport(parsedData);
      handleClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to import data.");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={!isImporting ? handleClose : undefined}
          className="fixed inset-0 z-[100] bg-zinc-900/40 dark:bg-black/60 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 rounded-xl w-full max-w-2xl flex flex-col max-h-[90vh] z-[101]"
          >
            <div className="flex items-center justify-between mb-6 shrink-0">
              <div>
                <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">{title}</h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                  Upload .csv or .xlsx files (up to 5 MB) to bulk import records.
                </p>
              </div>
              {!isImporting && (
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close import modal"
                  className="p-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-start gap-3 shrink-0">
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span className="text-sm font-medium text-rose-800 dark:text-rose-300">{error}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto min-h-0">
              {step === 1 && (
                <div
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`h-64 rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all ${
                    dragActive
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10"
                      : "border-zinc-300 dark:border-zinc-700 hover:border-blue-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv, .xlsx"
                    onChange={handleChange}
                    className="hidden"
                  />
                  <div className="p-4 rounded-full bg-zinc-100 dark:bg-zinc-800 mb-4">
                    <Upload className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                  </div>
                  <span className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
                    Drag &amp; Drop your file here
                  </span>
                  <span className="text-xs text-zinc-500 mt-1">or click to browse (.csv, .xlsx)</span>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                    <FileSpreadsheet className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-emerald-900 dark:text-emerald-100 truncate">
                        {file?.name}
                      </div>
                      <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {parsedData.length} records found
                      </div>
                    </div>
                  </div>

                  <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-xl border border-zinc-200 dark:border-zinc-700 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 uppercase font-bold text-[10px]">
                          <tr>
                            {parsedData.length > 0 &&
                              Object.keys(parsedData[0]).map((key, i) => (
                                <th key={i} className="px-4 py-3 whitespace-nowrap">
                                  {key}
                                </th>
                              ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-700/50">
                          {parsedData.slice(0, 5).map((row, i) => (
                            <tr key={i} className="text-zinc-700 dark:text-zinc-300">
                              {Object.values(row).map((val, j) => (
                                <td key={j} className="px-4 py-3 whitespace-nowrap max-w-[200px] truncate">
                                  {val !== null && val !== undefined && String(val) !== ""
                                    ? String(val)
                                    : "-"}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {parsedData.length > 5 && (
                      <div className="p-3 text-center text-xs font-semibold text-zinc-500 bg-white/50 dark:bg-[#111113] border-t border-zinc-200 dark:border-zinc-700">
                        + {parsedData.length - 5} more records
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {step === 2 && (
              <div className="flex items-center justify-end gap-3 mt-6 pt-6 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
                <button
                  type="button"
                  onClick={resetState}
                  disabled={isImporting}
                  className="px-5 py-2.5 rounded-xl font-bold text-sm text-zinc-700 dark:text-zinc-200 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50"
                >
                  Change File
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={isImporting || parsedData.length === 0}
                  className="px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {isImporting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Importing...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm Import ({parsedData.length})</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
