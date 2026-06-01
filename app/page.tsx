import { Suspense } from 'react';
import GitHubStatsViewer from '@/app/components/GitHubStatsViewer';

export default function Page() {
    return (
        <Suspense fallback={<div>加载中...</div>}>
            <GitHubStatsViewer />
        </Suspense>
    );
}