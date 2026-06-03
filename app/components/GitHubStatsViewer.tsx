'use client';

import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'next/navigation';
import githubColors from '@/public/data/colors.json';

interface GitHubStatsResponse {
    my_username: string;
    scope: string;
    summary: {
        total_repositories_analyzed: number;
        total_code_bytes: number;
    };
    languages_percentage: Record<string, string>;
    languages_by_bytes: Record<string, number>;
    repositories: string[];
}

export default function GitHubStatsViewer() {
    const searchParams = useSearchParams();
    const [username, setUsername] = useState(searchParams.get('username') || '');
    const [data, setData] = useState<GitHubStatsResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [cooldown, setCooldown] = useState(0);
    const isInitialized = useRef(false);

    // 检测是否为嵌入模式（隐藏搜索框和页脚）
    const isEmbed = searchParams.get('embed') === 'true';

    // 使用 useCallback 包装，以便在 useEffect 中安全引用
    const fetchStats = useCallback(async (targetUser?: string) => {
        const finalUser = targetUser || username;
        if (cooldown > 0 || loading) return;

        setLoading(true);
        setError(null);

        try {
            const queryParam = finalUser.trim() ? `?username=${encodeURIComponent(finalUser.trim())}` : '';
            const res = await fetch(`/api/github-stats${queryParam}`);

            if (!res.ok) {
                const errData = await res.json();
                throw new Error(errData.error || '获取数据失败');
            }

            const json = await res.json();
            setData(json);
            setCooldown(10);
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : '网络错误，请稍后再试';
            setError(errorMessage);
        } finally {
            setLoading(false);
        }
    }, [username, cooldown, loading]);

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        fetchStats();
    };

    useEffect(() => {
        if (cooldown > 0) {
            const timer = setTimeout(() => {
                setCooldown(prev => prev - 1);
            }, 1000);
            return () => clearTimeout(timer);
        }
    }, [cooldown]);

    // 初始化加载逻辑 (自动加载 URL 参数)
    useEffect(() => {
        // 只有在 URL 参数存在 且 未初始化过时才执行
        const urlUser = searchParams.get('username');
        if (urlUser && !isInitialized.current) {
            isInitialized.current = true; // 锁定，防止重复触发
            fetchStats(urlUser);
        }
        // 依赖数组只放必要的参数，去掉 data 和 loading
    }, [searchParams, fetchStats]);

    // 饼图逻辑
    let cumulativePercent = 0;
    const gradientParts: string[] = [];
    const legendItems: Array<{ lang: string; percentStr: string; color: string; bytes: number }> = [];

    if (data && data.languages_percentage) {
        Object.entries(data.languages_percentage).forEach(([lang, percentStr], index) => {
            const percent = parseFloat(percentStr.replace('%', ''));
            const nextPercent = cumulativePercent + percent;

            // 使用动态颜色生成
            const color = githubColors[lang as keyof typeof githubColors]?.color || '#8b5cf6';

            gradientParts.push(`${color} ${cumulativePercent}% ${nextPercent}%`);
            legendItems.push({ lang, percentStr, color, bytes: data.languages_by_bytes[lang] });

            cumulativePercent = nextPercent;
        });
    }

    // 动态链接生成
    const host = typeof window !== 'undefined' ? window.location.origin : '';
    const queryBase = username.trim() ? `?username=${encodeURIComponent(username.trim())}` : '';
    const apiEndpointUrl = `${host}/api/github-stats${queryBase}`;
    const embedUrl = `${host}${queryBase}${queryBase ? '&' : '?'}embed=true`;
    const embedCode = `<iframe src="${embedUrl}" width="100%" height="520" frameborder="0"></iframe>`;

    return (
        <div className={`max-w-4xl mx-auto px-5 font-sans text-gray-800 ${isEmbed ? 'my-2' : 'my-10'}`}>
            {!isEmbed && (
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 transition-shadow hover:shadow-md mb-8">
                    <h2 className="mb-2 text-2xl font-bold text-gray-900">🔍 GitHub 编程语言使用量百分比查询</h2>
                    <p className="mb-6 text-sm text-gray-500">查询自己哪个语言用的最多吧！不支持fork仓库+纯二进制文件仓库</p>

                    <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
                        <input
                            type="text"
                            placeholder="输入 GitHub 用户名"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            disabled={loading}
                            aria-label="GitHub 用户名"
                            required
                            className="flex-1 px-4 py-3 rounded-xl border border-gray-200 text-sm outline-none transition-all focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 disabled:bg-gray-50"
                        />
                        <button
                            type="submit"
                            disabled={loading || cooldown > 0}
                            className={`px-6 py-3 rounded-xl text-sm font-semibold text-white transition-all duration-200 
                                ${cooldown > 0 ? 'bg-gray-400 cursor-not-allowed' : loading ? 'bg-blue-600 opacity-80 cursor-wait' : 'bg-blue-600 hover:bg-blue-700 active:scale-95'}`}
                        >
                            {loading ? '分析中...' : cooldown > 0 ? `冷却 (${cooldown}s)` : '分析'}
                        </button>
                    </form>
                    {error && <p className="mt-3 text-sm text-red-500 font-medium">⚠️ {error}</p>}
                </div>
            )}

            {data && (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 ease-out">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
                        <div className="flex flex-col items-center justify-center py-4">
                            <div
                                className="w-56 h-56 rounded-full shadow-lg transition-transform hover:scale-105 duration-300"
                                style={{ background: gradientParts.length > 0 ? `conic-gradient(${gradientParts.join(', ')})` : '#f3f4f6' }}
                            />
                            <p className="mt-6 font-semibold text-lg text-gray-800">@{data.my_username} 的编程语言大饼图</p>
                        </div>

                        <div className="flex flex-col justify-center">
                            <h3 className="mb-4 text-base font-semibold text-gray-700">💡 使用的语言排行</h3>
                            <div className="flex flex-col gap-3 max-h-60 overflow-y-auto pr-2 scrollbar-thin">
                                {legendItems.map((item, idx) => (
                                    <div key={idx} className="flex justify-between items-center text-sm p-2 rounded-lg hover:bg-gray-50">
                                        <div className="flex items-center gap-3">
                                            <span className="w-3 h-3 rounded-full" style={{ background: item.color }} />
                                            <span className="font-medium text-gray-700">{item.lang}</span>
                                        </div>
                                        <div className="text-gray-500 flex items-center gap-2">
                                            <span className="font-semibold text-gray-900">{item.percentStr}</span>
                                            <span className="text-xs text-gray-400">({item.bytes.toLocaleString()} B)</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* 数据统计卡片 */}
                    <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center justify-center">
                            <span className="text-gray-500 text-sm font-medium">分析仓库总数</span>
                            <strong className="text-gray-900 text-3xl font-bold">{data.summary.total_repositories_analyzed}</strong>
                        </div>
                        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center justify-center">
                            <span className="text-gray-500 text-sm font-medium">代码总字节（预测，并非准确数据）</span>
                            <strong className="text-gray-900 text-2xl font-bold">{data.summary.total_code_bytes.toLocaleString()}</strong>
                        </div>
                    </div>

                    {!isEmbed && (
                        <div className="mt-8 bg-slate-50 p-6 rounded-2xl border border-slate-200 shadow-inner">
                            <h3 className="mb-5 text-base font-bold text-slate-800">🛠️ api与外部嵌入</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wider">🔗 原始 JSON API</label>
                                    <div className="flex gap-2">
                                        <input type="text" readOnly value={apiEndpointUrl} className="flex-1 px-3 py-2 bg-white border rounded-lg text-sm font-mono text-slate-600 outline-none" />
                                        <button onClick={() => navigator.clipboard.writeText(apiEndpointUrl)} className="px-4 py-2 bg-white border rounded-lg text-sm hover:bg-slate-100 active:scale-95 transition-all">复制</button>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wider">🖼️ Iframe 嵌入代码</label>
                                    <div className="flex gap-2">
                                        <input type="text" readOnly value={embedCode} className="flex-1 px-3 py-2 bg-white border rounded-lg text-sm font-mono text-slate-600 outline-none" />
                                        <button onClick={() => navigator.clipboard.writeText(embedCode)} className="px-4 py-2 bg-white border rounded-lg text-sm hover:bg-slate-100 active:scale-95 transition-all">复制</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}