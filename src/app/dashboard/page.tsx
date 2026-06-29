"use client";

import React, { useState, useCallback } from "react";
import {
  ReactFlow,
  Controls,
  Background,
  applyNodeChanges,
  applyEdgeChanges,
  Node,
  Edge,
  NodeChange,
  EdgeChange,
} from "@xyflow/react";
import { ArrowRight, BookOpen, Video } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import "@xyflow/react/dist/style.css";

const initialNodes: Node[] = [
  {
    id: "1",
    position: { x: 50, y: 50 },
    data: { label: (
      <div className="bg-[#292524] border border-stone-800 text-stone-200 px-4 py-3 rounded-lg text-sm font-medium shadow-sm min-w-[180px] flex items-center justify-between">
        Crisis Management
      </div>
    ) },
    type: "default",
    style: { background: "#292524", border: "1.5px solid #27272a", color: "#e7e5e4" },
  },
  {
    id: "2",
    position: { x: 50, y: 180 },
    data: { label: (
      <div className="bg-[#292524] border border-stone-800 text-stone-200 px-4 py-3 rounded-lg text-sm font-medium shadow-sm min-w-[180px] flex items-center justify-between">
        Operations Scheduling
      </div>
    ) },
    type: "default",
    style: { background: "#292524", border: "1.5px solid #27272a", color: "#e7e5e4" },
  },
  {
    id: "3",
    position: { x: 50, y: 310 },
    data: { label: (
      <div className="bg-[#292524] border border-stone-800 text-stone-200 px-4 py-3 rounded-lg text-sm font-medium shadow-sm min-w-[180px] flex items-center justify-between">
        Client Communication
      </div>
    ) },
    type: "default",
    style: { background: "#292524", border: "1.5px solid #27272a", color: "#e7e5e4" },
  },
  {
    id: "target",
    position: { x: 500, y: 150 },
    data: { label: (
      <div className="bg-[#292524] border border-stone-700 text-[#F5F5F0] font-bold px-6 py-5 rounded-xl min-w-[240px] flex flex-col gap-2">
        Technical Project Manager
        <span className="text-amber-600 font-bold bg-amber-700/10 px-2.5 py-1 rounded text-xs w-max mt-2">85% Match</span>
      </div>
    ) },
    type: "default",
    style: { background: "#292524", border: "2px solid #44403c", color: "#f5f5f0", fontWeight: 700 },
  },
];

const initialEdges: Edge[] = [
  {
    id: "e1-target",
    source: "1",
    target: "target",
    animated: true,
    style: { stroke: "#d97706", strokeWidth: 2.5 },
  },
  {
    id: "e2-target",
    source: "2",
    target: "target",
    animated: true,
    style: { stroke: "#d97706", strokeWidth: 2.5 },
  },
  {
    id: "e3-target",
    source: "3",
    target: "target",
    animated: true,
    style: { stroke: "#d97706", strokeWidth: 2.5 },
  },
];

export default function DashboardPage() {
  const [nodes, setNodes] = useState<Node[]>(initialNodes);
  const [edges, setEdges] = useState<Edge[]>(initialEdges);
  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes(nds => applyNodeChanges(changes, nds));
  }, []);
  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges(eds => applyEdgeChanges(changes, eds));
  }, []);

  return (
    <div className="w-full max-w-7xl mx-auto px-8 py-8 flex flex-col gap-6 bg-[#1A1614] min-h-screen">
      <h1 className="font-serif text-3xl font-bold text-[#F5F5F0]">Your Career Map</h1>
      <div className="w-full h-[500px] bg-[#292524]/30 border border-stone-800/80 rounded-xl relative overflow-hidden">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          fitView
        >
          <Background color="#444" gap={16} />
          <Controls />
        </ReactFlow>
      </div>
      <div className="flex justify-center w-full mt-6">
        <Sheet>
          <SheetTrigger
            render={
              <button
                type="button"
                className="bg-[#B45309] hover:bg-[#92400e] text-[#F5F5F0] px-8 py-4 rounded-full text-base font-medium flex items-center gap-2 transition-transform hover:scale-105 shadow-lg"
              />
            }
          >
            Generate My Learning Roadmap <ArrowRight size={18} />
          </SheetTrigger>
          <SheetContent className="bg-[#1A1614] border-stone-800 text-[#F5F5F0] w-full sm:max-w-md overflow-y-auto">
            <SheetHeader>
              <SheetTitle className="text-[#F5F5F0] font-serif text-2xl">Your Custom Roadmap</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col gap-6 mt-8">
              {/* Step 1 */}
              <div className="bg-[#292524] border border-stone-800 rounded-xl p-5 flex gap-4 items-start">
                <BookOpen className="text-amber-600 mt-1" size={24} />
                <div>
                  <div className="font-semibold text-[#F5F5F0]">Step 1: Agile Methodologies</div>
                  <a href="#" className="text-amber-600 hover:text-amber-500 text-sm font-medium underline">View Coursera Course</a>
                </div>
              </div>
              {/* Step 2 */}
              <div className="bg-[#292524] border border-stone-800 rounded-xl p-5 flex gap-4 items-start">
                <BookOpen className="text-amber-600 mt-1" size={24} />
                <div>
                  <div className="font-semibold text-[#F5F5F0]">Step 2: JIRA Workflow Configuration</div>
                  <a href="#" className="text-amber-600 hover:text-amber-500 text-sm font-medium underline">Read Atlassian Docs</a>
                </div>
              </div>
              {/* Step 3 */}
              <div className="bg-[#292524] border border-stone-800 rounded-xl p-5 flex gap-4 items-start">
                <Video className="text-amber-600 mt-1" size={24} />
                <div>
                  <div className="font-semibold text-[#F5F5F0]">Step 3: Basic SQL</div>
                  <a href="#" className="text-amber-600 hover:text-amber-500 text-sm font-medium underline">Interactive Codecademy Module</a>
                </div>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
