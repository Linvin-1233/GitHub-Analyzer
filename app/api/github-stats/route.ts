import { NextRequest, NextResponse } from "next/server";

interface GraphQLLanguageEdge {
    size: number;
    node: { name: string };
}

interface GraphQLRepoNode {
    nameWithOwner: string;
    isFork: boolean;
    languages: {
        edges: GraphQLLanguageEdge[];
    };
}

interface GraphQLResponse {
    data?: {
        user?: {
            login: string;
            repositories: { nodes: GraphQLRepoNode[] };
            repositoriesContributedTo: { nodes: GraphQLRepoNode[] };
        };
    };
    errors?: Array<{ message: string }>;
}

interface ApiResponse {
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

export const dynamic = "force-dynamic";
const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

async function fetchWithRetry(url: string, options: RequestInit, retries = 3, delay = 1000): Promise<Response> {
    for (let i = 0; i < retries; i++) {
        const res = await fetch(url, options);

        if (res.status === 429 || (res.status >= 500 && res.status <= 504)) {
            const retryAfter = res.headers.get("Retry-After");
            const waitTime = retryAfter ? parseInt(retryAfter, 10) * 1000 : delay * Math.pow(2, i);
            await new Promise((resolve) => setTimeout(resolve, waitTime));
            continue;
        }
        return res;
    }
    return fetch(url, options);
}

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const username = searchParams.get("username");

    if (!process.env.GITHUB_TOKEN) {
        return NextResponse.json({ error: "Missing GITHUB_TOKEN" }, { status: 500, headers: corsHeaders });
    }

    if (!username || !username.trim()) {
        return NextResponse.json({ error: "Invalid username" }, { status: 400, headers: corsHeaders });
    }

    const graphqlUrl = "https://api.github.com/graphql";

    const headers: Record<string, string> = {
        "User-Agent": "Clean-GitHub-Stats-V12.2",
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    };

    const query = `
        query($login: String!) {
            user(login: $login) {
                login
                repositories(first: 60, orderBy: { field: UPDATED_AT, direction: DESC }) {
                    nodes {
                        nameWithOwner
                        isFork
                        languages(first: 10) {
                            edges {
                                size
                                node { name }
                            }
                        }
                    }
                }
                repositoriesContributedTo(first: 60, contributionTypes: [COMMIT]) {
                    nodes {
                        nameWithOwner
                        isFork
                        languages(first: 10) {
                            edges {
                                size
                                node { name }
                            }
                        }
                    }
                }
            }
        }
    `;

    try {
        const res = await fetchWithRetry(graphqlUrl, {
            method: "POST",
            headers,
            body: JSON.stringify({
                query,
                variables: { login: username }
            }),
        });

        if (!res.ok) {
            return NextResponse.json(
                { error: "GitHub API error" },
                { status: res.status, headers: corsHeaders }
            );
        }

        const body = (await res.json()) as GraphQLResponse;

        if (body.errors) {
            return NextResponse.json(
                { error: "GraphQL error", details: body.errors },
                { status: 400, headers: corsHeaders }
            );
        }

        const user = body.data?.user;
        if (!user) {
            return NextResponse.json(
                { error: "User not found" },
                { status: 404, headers: corsHeaders }
            );
        }

        const targetUser = user.login;

        const languageStats: Record<string, number> = {};
        const repoSet = new Set<string>();

        const allRepos = [
            ...(user.repositories.nodes || []),
            ...(user.repositoriesContributedTo.nodes || []),
        ];

        for (const repo of allRepos) {
            if (!repo?.nameWithOwner) continue;
            if (repo.isFork) continue;

            const owner = repo.nameWithOwner.split("/")[0];
            const isOwned = owner.toLowerCase() === targetUser.toLowerCase();
            const isContributed = !isOwned;

            if (isOwned) {
                repoSet.add(repo.nameWithOwner);

                for (const edge of repo.languages.edges) {
                    const lang = edge.node.name;
                    languageStats[lang] = (languageStats[lang] || 0) + edge.size;
                }
                continue;
            }

            if (isContributed) {
                repoSet.add(repo.nameWithOwner);

                for (const edge of repo.languages.edges) {
                    const lang = edge.node.name;
                    if (!languageStats[lang]) continue;

                    languageStats[lang] += edge.size;
                }
            }
        }

        const totalBytes = Object.values(languageStats).reduce(
            (a, b) => a + b,
            0
        );

        const sorted = Object.entries(languageStats).sort(
            (a, b) => b[1] - a[1]
        );

        const languages_percentage: Record<string, string> = {};
        const languages_by_bytes: Record<string, number> = {};

        for (const [lang, bytes] of sorted) {
            const percent =
                totalBytes > 0 ? ((bytes / totalBytes) * 100).toFixed(1) : "0.0";

            languages_percentage[lang] = `${percent}%`;
            languages_by_bytes[lang] = Math.round(bytes);
        }

        const result: ApiResponse = {
            my_username: targetUser,
            scope: "GitHub-Analyzer-V1.12",
            summary: {
                total_repositories_analyzed: repoSet.size,
                total_code_bytes: Math.round(totalBytes),
            },
            languages_percentage,
            languages_by_bytes,
            repositories: [...repoSet],
        };

        return NextResponse.json(result, {
            status: 200,
            headers: {
                "Cache-Control": "public, max-age=600",
                ...corsHeaders,
            },
        });
    } catch (e: unknown) {
        return NextResponse.json(
            { error: e instanceof Error ? e.message : "unknown error" },
            { status: 500, headers: corsHeaders }
        );
    }
}

// 补充显式的 OPTIONS 预检请求响应函数
export async function OPTIONS() {
    return new NextResponse(null, {
        status: 204,
        headers: {
            ...corsHeaders,
            "Access-Control-Max-Age": "86400",
        },
    });
}