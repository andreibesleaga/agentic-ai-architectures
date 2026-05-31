"use client";

import { useState } from "react";
import { ChatWidget } from "@/components/ChatWidget";
import { ManagerPanel } from "@/components/ManagerPanel";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<"customer" | "manager">("customer");

  return (
    <main className="max-w-4xl mx-auto p-6">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">
          Customer Support Resolution System
        </h1>
        <p className="text-gray-600 mt-2">
          Multi-agent hybrid orchestration demo — Chapter 1 Reference Implementation
        </p>
      </header>

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setActiveTab("customer")}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === "customer"
              ? "bg-blue-600 text-white"
              : "bg-white text-gray-700 hover:bg-gray-100 border"
          }`}
        >
          Customer View
        </button>
        <button
          onClick={() => setActiveTab("manager")}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === "manager"
              ? "bg-blue-600 text-white"
              : "bg-white text-gray-700 hover:bg-gray-100 border"
          }`}
        >
          Manager Approvals
        </button>
      </div>

      {/* Views */}
      {activeTab === "customer" ? <ChatWidget /> : <ManagerPanel />}
    </main>
  );
}
