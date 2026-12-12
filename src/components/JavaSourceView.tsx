import React, { useEffect, useState } from 'react';
import { BookOpen, Check, Copy, Download, FileCode2, FolderTree, Play } from 'lucide-react';

interface JavaFileEntry {
  path: string;
  size: number;
}

interface OpenApiSpec {
  openapi: string;
  info: { title: string; version: string; description: string };
  paths: Record<string, Record<string, { summary: string; tags?: string[] }>>;
}

export const JavaSourceView: React.FC = () => {
  const [viewMode, setViewMode] = useState<'SOURCE' | 'OPENAPI'>('SOURCE');
  const [files, setFiles] = useState<JavaFileEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  const [apiSpec, setApiSpec] = useState<OpenApiSpec | null>(null);
  const [tryResult, setTryResult] = useState<{ path: string; body: string } | null>(null);
  const [tryBusy, setTryBusy] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/java-source')
      .then((r) => r.json())
      .then((d) => {
        const list = (d.files || []) as JavaFileEntry[];
        setFiles(list);
        const defaultFile =
          list.find((f) => f.path.endsWith('README.md')) ||
          list.find((f) => f.path.endsWith('AtmController.java')) ||
          list[0];
        if (defaultFile) {
          setSelectedPath(defaultFile.path);
        }
      })
      .finally(() => setLoading(false));

    fetch('/api/docs')
      .then((r) => r.json())
      .then((spec) => setApiSpec(spec as OpenApiSpec))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    fetch(`/api/java-source/file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.content === 'string') setContent(d.content);
      });
  }, [selectedPath]);

  const handleCopy = async () => {
    if (!content) return;
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!content || !selectedPath) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedPath.split('/').pop() || 'source.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTryGetEndpoint = async (endpoint: string) => {
    setTryBusy(endpoint);
    try {
      const res = await fetch(endpoint);
      const text = await res.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // leave plain text
      }
      setTryResult({ path: endpoint, body: formatted.slice(0, 3200) });
    } finally {
      setTryBusy(null);
    }
  };

  return (
    <div className="space-y-5 nexus-page-enter">
      <div className="rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold">Java Spring Boot + MySQL Codebase & OpenAPI Docs</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Layered Spring Boot 3.3 backend (Controller, Service, Repository, Entity, Security, OpenAPI, JUnit 5 Tests) and MySQL schema in <span className="font-mono">/spring-boot-atm</span>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('SOURCE')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'SOURCE' ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>Source ({files.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('OPENAPI')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'OPENAPI' ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>OpenAPI / Swagger</span>
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'SOURCE' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Project File Explorer */}
          <div className="lg:col-span-4 rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-4 flex flex-col h-[600px]">
            <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <FolderTree className="w-4 h-4 text-cyan-500" />
              <span className="text-xs font-semibold">spring-boot-atm/</span>
            </div>
            {loading ? (
              <p className="text-xs text-slate-500">Loading project tree...</p>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                {files.map((f) => {
                  const active = selectedPath === f.path;
                  return (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => setSelectedPath(f.path)}
                      className={`w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                        active
                          ? 'bg-cyan-600 text-white font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        <span className="font-mono text-[11px] truncate">{f.path}</span>
                      </span>
                      <span className="font-mono text-[10px] opacity-70 shrink-0">
                        {(f.size / 1024).toFixed(1)}k
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Code Viewer */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 flex flex-col h-[600px] overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-slate-900">
              <span className="font-mono text-xs text-cyan-300 truncate">{selectedPath || 'Select a file'}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 hover:border-cyan-400 text-xs transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-xs font-medium transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre">
              {content}
            </pre>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 rounded-xl nexus-glass bg-white dark:bg-slate-900/75 p-5 space-y-3">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
              <p className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                OpenAPI {apiSpec?.openapi || '3.0.3'} · Springdoc Parity (/swagger-ui.html)
              </p>
              <h3 className="text-base font-bold mt-0.5">{apiSpec?.info.title || 'ATM NEXUS X API'}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{apiSpec?.info.description}</p>
            </div>

            <div className="space-y-2">
              {apiSpec &&
                Object.entries(apiSpec.paths).map(([path, methods]) =>
                  Object.entries(methods).map(([method, meta]) => {
                    const upper = method.toUpperCase();
                    const canTry = upper === 'GET' && !path.includes('admin');
                    return (
                      <div
                        key={`${upper}-${path}`}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono font-bold ${
                                upper === 'GET'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : upper === 'POST'
                                    ? 'text-cyan-600 dark:text-cyan-400'
                                    : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {upper}
                            </span>
                            <span className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                              {path}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{meta.summary}</p>
                        </div>
                        {canTry && (
                          <button
                            type="button"
                            disabled={tryBusy === path}
                            onClick={() => handleTryGetEndpoint(path)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-[11px] font-medium shrink-0"
                          >
                            <Play className="w-3 h-3 text-cyan-500" />
                            <span>{tryBusy === path ? 'Testing...' : 'Try GET'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-xs font-semibold text-cyan-300">Live Endpoint Response Inspector</span>
              <span className="text-[11px] font-mono text-slate-400">{tryResult?.path || '/api/docs'}</span>
            </div>
            <pre className="text-[11px] font-mono text-slate-200 overflow-auto max-h-[520px] whitespace-pre-wrap">
              {tryResult?.body || JSON.stringify(apiSpec, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
