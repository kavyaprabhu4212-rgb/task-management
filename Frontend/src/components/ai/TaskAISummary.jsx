import { useState } from "react";
import axiosInstance from "../../api/axiosInstance";

function TaskAISummary({ taskId }) {
    const [summaryData, setSummaryData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [expanded, setExpanded] = useState(true);

    const handleSummarize = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await axiosInstance.post(`/api/ai/summarize/${taskId}`);
            setSummaryData(response.data?.data || null);
            setExpanded(true);
        } catch (err) {
            const status = err.response?.status;
            const serverMessage = err.response?.data?.message;

            if (status === 429) {
                setError(
                    serverMessage ||
                    "Rate limit exceeded (max 5 AI summaries per 15 minutes). Please wait before trying again."
                );
            } else {
                setError(
                    serverMessage ||
                    "Failed to generate AI summary. Please try again."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="mt-4 pt-4 border-t border-gray-100">
            <div className="flex items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={handleSummarize}
                    disabled={loading}
                    className="w-full bg-purple-600 text-white py-2 px-4 rounded-lg text-sm font-medium hover:bg-purple-700 disabled:opacity-50 transition"
                >
                    {loading ? "Generating AI Summary..." : "Generate AI Summary"}
                </button>

                {summaryData && (
                    <button
                        type="button"
                        onClick={() => setExpanded((prev) => !prev)}
                        className="text-xs text-purple-700 font-semibold px-2 py-1 hover:underline shrink-0"
                    >
                        {expanded ? "Hide" : "Show"}
                    </button>
                )}
            </div>

            {error && (
                <div className="mt-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg p-3">
                    {error}
                </div>
            )}

            {summaryData && expanded && (
                <div className="mt-3 bg-purple-50 border border-purple-200 rounded-xl p-4 text-sm space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-purple-900">
                            AI Task Insights
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-200 text-purple-900">
                            Urgency: {summaryData.urgency}
                        </span>
                    </div>

                    {summaryData.summary && (
                        <p className="text-gray-700">{summaryData.summary}</p>
                    )}

                    {summaryData.keyPoints?.length > 0 && (
                        <div>
                            <p className="font-semibold text-gray-800 mb-1">Key Points</p>
                            <ul className="list-disc list-inside text-gray-700 space-y-0.5">
                                {summaryData.keyPoints.map((point, index) => (
                                    <li key={index}>{point}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {summaryData.actionItems?.length > 0 && (
                        <div>
                            <p className="font-semibold text-gray-800 mb-1">Action Items</p>
                            <ul className="list-disc list-inside text-gray-700 space-y-0.5">
                                {summaryData.actionItems.map((item, index) => (
                                    <li key={index}>{item}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {summaryData.nextSteps?.length > 0 && (
                        <div>
                            <p className="font-semibold text-gray-800 mb-1">Next Steps</p>
                            <ul className="list-disc list-inside text-gray-700 space-y-0.5">
                                {summaryData.nextSteps.map((step, index) => (
                                    <li key={index}>{step}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default TaskAISummary;
