"use client";

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
} from "@xyflow/react";
import { useEffect } from "react";
import "@xyflow/react/dist/style.css";

type FlowCanvasProps = {
  nodes: Node[];
  edges: Edge[];
};

function FlowCanvasInner({ nodes, edges }: FlowCanvasProps) {
  const [flowNodes, setFlowNodes, onNodesChange] = useNodesState(nodes);
  const [flowEdges, setFlowEdges, onEdgesChange] = useEdgesState(edges);

  useEffect(() => {
    setFlowNodes(nodes);
  }, [nodes, setFlowNodes]);

  useEffect(() => {
    setFlowEdges(edges);
  }, [edges, setFlowEdges]);

  return (
    <div className="relative h-full min-h-[520px] w-full overflow-hidden rounded-xl border border-stone-800/80 bg-[#1A1614]">
      {flowNodes.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
          <p className="max-w-sm text-sm leading-6 text-stone-500">
            Generate a pivot roadmap to render extracted skills, career
            milestones, and deterministic amber connections.
          </p>
        </div>
      ) : null}

      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        fitView
        fitViewOptions={{ padding: 0.12, minZoom: 0.55, maxZoom: 1 }}
        minZoom={0.55}
        maxZoom={1.5}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        panOnDrag
        zoomOnScroll
        zoomOnPinch
        zoomOnDoubleClick
        proOptions={{ hideAttribution: true }}
        className="bg-[#1A1614]"
      >
        <Background
          variant={BackgroundVariant.Dots}
          color="#44403C"
          gap={18}
          size={1.3}
        />
        <MiniMap
          pannable
          zoomable
          bgColor="#292524"
          maskColor="rgba(26, 22, 20, 0.72)"
          nodeColor="#D97706"
          nodeStrokeColor="#F5F5F0"
          nodeBorderRadius={8}
          className="!border !border-stone-800 !bg-[#292524]"
        />
        <Controls
          className="!border !border-stone-800 !bg-[#292524] !text-[#F5F5F0]"
          showInteractive={false}
        />
      </ReactFlow>
    </div>
  );
}

export default function FlowCanvas(props: FlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
