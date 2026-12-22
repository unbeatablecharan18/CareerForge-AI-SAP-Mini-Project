/**
 * CareerForge AI - Sandbox Code Editor
 * Interview code submission editor.
 */
import React, { useState } from 'react';
import { RotateCcw, Terminal } from 'lucide-react';


interface SandboxCodeEditorProps {
  draft?: string;
  initialCode?: string;
  language?: string;
  onCodeChange?: (code: string) => void;
  className?: string;
}

export const SandboxCodeEditor: React.FC<SandboxCodeEditorProps> = ({
  draft,
  initialCode = '// Write your code solution here\nfunction solution() {\n  return true;\n}\n\nconsole.log("Result:", solution());',
  language = 'javascript',
  onCodeChange,
  className = '',
}) => {
  const [code, setCode] = useState(draft || initialCode);
  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    if (onCodeChange) onCodeChange(newCode);
  };

  const handleReset = () => {
    setCode(initialCode);
    if (onCodeChange) onCodeChange(initialCode);
  };

  return (
    <div className={`flex flex-col rounded-xl overflow-hidden border border-slate-800 bg-slate-950 ${className}`}>
      {/* Editor Toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-cyan-400" />
          <span className="font-mono font-medium text-slate-300">Solution editor ({language})</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleReset}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Reset code"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

        </div>
      </div>

      {/* Code Textarea */}
      <div className="relative font-mono text-xs">
        <textarea
          value={code}
          onChange={e => handleCodeChange(e.target.value)}
          rows={10}
          spellCheck={false}
          className="w-full bg-slate-950 text-slate-200 p-4 font-mono text-xs leading-relaxed resize-y focus:outline-none focus:ring-1 focus:ring-indigo-500"
          placeholder="// Type your code solution..."
        />
      </div>

      <p className="border-t border-slate-800 px-4 py-2 text-xs text-slate-300">
        Submit your code for interview feedback. Code execution is unavailable.
      </p>
    </div>
  );
};
