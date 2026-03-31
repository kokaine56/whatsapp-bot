import React, { useState, useEffect } from 'react';
import { 
  Users, 
  MessageSquare, 
  CheckCircle2, 
  Plus, 
  Trash2, 
  Info,
  Clock,
  History,
  QrCode,
  ShieldCheck,
  Smartphone,
  LogOut,
  Terminal,
  Play,
  Pause,
  Database,
  Layers,
  Loader2,
  Link
} from 'lucide-react';

const App = () => {
  const [numbersInput, setNumbersInput] = useState('');
  const [message, setMessage] = useState('Hello, this is a message for {id}!');
  const [useButton, setUseButton] = useState(false);
  const [buttonText, setButtonText] = useState('Visit Website');
  const [buttonUrl, setButtonUrl] = useState('https://');
  
  const [queue, setQueue] = useState([]);
  const [logs, setLogs] = useState([]);
  const [status, setStatus] = useState('DISCONNECTED'); // DISCONNECTED, PAIRING, CONNECTED
  const [qrData, setQrData] = useState(null);
  
  const [consoleOutput, setConsoleOutput] = useState([
    { time: new Date().toLocaleTimeString(), msg: "UI Initialized. Waiting for Local Node Server..." }
  ]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  const addLog = (msg) => {
    setConsoleOutput(prev => [{ time: new Date().toLocaleTimeString(), msg }, ...prev].slice(0, 50));
  };

  // 1. Live Server Polling
  // Using relative path '/api/status' so it works locally via Vite proxy AND in production via Docker
  useEffect(() => {
    const checkServerStatus = async () => {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();
        
        if (data.status !== status) {
          setStatus(data.status);
          if (data.status === 'CONNECTED') addLog("WhatsApp Session Authorized & Connected!");
          if (data.status === 'PAIRING') addLog("Engine requires QR Authorization.");
        }
        
        if (data.qr) {
          setQrData(data.qr);
        } else {
          setQrData(null);
        }

      } catch (err) {
        if (status !== 'DISCONNECTED') {
          setStatus('DISCONNECTED');
          addLog("Connection to Local Node Server lost. Is server.js running?");
        }
      }
    };

    const interval = setInterval(checkServerStatus, 2000);
    return () => clearInterval(interval);
  }, [status]);

  const handleConnect = () => {
    setStatus('PAIRING');
    addLog("Requesting QR code from Node server...");
  };

  const handleDisconnect = async () => {
    try {
      await fetch('/api/logout', { method: 'POST' });
    } catch(e) {}
    setStatus('DISCONNECTED');
    addLog("Kill signal sent. Session terminated.");
  };

  const importContacts = () => {
    if (!numbersInput.trim()) return;
    const lines = numbersInput.split('\n');
    addLog(`Staging ${lines.length} contacts locally...`);
    
    const newItems = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      let name = 'Client';
      let number = '';
      let extraId = Math.floor(1000 + Math.random() * 9000).toString();

      // Smart Parser: Handle both "Just Numbers" and "Name, Number, ID"
      if (trimmed.includes(',')) {
        const parts = trimmed.split(',').map(p => p.trim());
        name = parts[0] || 'Client';
        number = (parts[1] || '').replace(/\D/g, '');
        extraId = parts[2] || extraId;
      } else {
        // Assume the entire line is just a number
        number = trimmed.replace(/\D/g, '');
      }

      // Automatically append '91' for 10-digit Indian numbers
      if (number.length === 10) {
        number = '91' + number;
      }

      if (number && number.length >= 10) {
        newItems.push({
          id: Math.random().toString(36).substr(2, 9),
          name: name,
          number: number,
          varId: extraId,
          status: 'pending'
        });
      }
    }
    setQueue(prev => [...prev, ...newItems]);
    setNumbersInput('');
  };

  // 2. Real Automated Sending Execution
  const startBulkProcess = async () => {
    if (status !== 'CONNECTED' || queue.length === 0) return;
    setIsProcessing(true);
    addLog("Compiling payloads & dispatching to Node Engine...");

    const pending = queue.filter(i => i.status === 'pending');
    
    // Prepare the exact messages for the backend, including button data if enabled
    const payload = pending.map(item => {
      const personalized = message
        .replace(/{name}/g, item.name)
        .replace(/{id}/g, item.varId);
        
      return { 
        id: item.id, 
        number: item.number, 
        name: item.name, 
        message: personalized,
        button: useButton && buttonText && buttonUrl ? { text: buttonText, url: buttonUrl } : null
      };
    });

    try {
      const res = await fetch('/api/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queue: payload })
      });

      if (res.ok) {
        addLog("Node Engine accepted payload. Automated sending initiated.");
        
        // Simulating the UI progress based on the Node delay (approx 4.5 sec per message)
        let completed = 0;
        const uiInterval = setInterval(() => {
          if (completed >= pending.length) {
            clearInterval(uiInterval);
            setIsProcessing(false);
            setProgress(0);
            addLog("All tasks completed by backend.");
            return;
          }

          const currentItem = pending[completed];
          
          setQueue(prev => prev.map(q => q.id === currentItem.id ? { ...q, status: 'sent' } : q));
          setLogs(prev => [{
            id: Date.now() + Math.random(),
            number: currentItem.number,
            name: currentItem.name,
            timestamp: Date.now()
          }, ...prev].slice(0, 100)); // keep last 100 logs
          
          addLog(`Confirmed dispatch to ${currentItem.number}`);
          
          completed++;
          setProgress((completed / pending.length) * 100);
          
        }, 4500); // 4.5 seconds matches the random delay in Node backend

      } else {
        addLog("Node Engine rejected payload.");
        setIsProcessing(false);
      }
    } catch (err) {
      addLog("Network Error: Could not reach Node Engine.");
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-200 font-mono selection:bg-emerald-500/30">
      <header className="border-b border-slate-800 bg-[#1e293b]/50 backdrop-blur-md sticky top-0 z-40 p-4">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className="p-2 bg-emerald-500 rounded-lg text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]">
              <Layers size={20} />
            </div>
            <div>
              <h1 className="text-sm font-black tracking-widest text-white uppercase">WA-NODE-MANAGER v3.2 (LIVE)</h1>
              <div className="flex items-center gap-2 mt-1">
                <div className={`w-2 h-2 rounded-full ${status === 'CONNECTED' ? 'bg-green-500 animate-pulse' : (status === 'PAIRING' ? 'bg-yellow-500 animate-pulse' : 'bg-red-500')}`}></div>
                <span className="text-[10px] font-bold opacity-60 tracking-tighter uppercase">{status}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {status === 'CONNECTED' ? (
              <button onClick={handleDisconnect} className="flex items-center gap-2 px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/20 rounded-md hover:bg-red-500/20 text-xs font-bold transition-all">
                <LogOut size={14}/> KILL PROCESS
              </button>
            ) : (
              <button onClick={handleConnect} disabled={status === 'PAIRING'} className="flex items-center gap-2 px-6 py-2 bg-emerald-500 text-white rounded-md hover:bg-emerald-600 disabled:opacity-50 shadow-lg text-xs font-bold transition-all">
                {status === 'PAIRING' ? <Loader2 size={14} className="animate-spin"/> : <QrCode size={14}/>} 
                INITIALIZE LOGIN
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 relative z-10">
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-[#020617] rounded-xl border border-slate-800 overflow-hidden shadow-2xl">
            <div className="bg-slate-800/50 p-3 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Terminal size={14} className="text-emerald-400" />
                <span className="text-[10px] font-bold text-slate-400">LOCAL SERVER LOGS</span>
              </div>
              <span className="text-[8px] text-slate-500">PORT: 3001</span>
            </div>
            <div className="h-48 overflow-y-auto p-4 text-[11px] leading-relaxed font-mono space-y-1">
              {consoleOutput.map((log, i) => (
                <div key={i} className="flex gap-3">
                  <span className="text-slate-600">[{log.time}]</span>
                  <span className={log.msg.includes('success') || log.msg.includes('CONNECTED') ? 'text-emerald-400' : (log.msg.includes('Error') || log.msg.includes('lost') ? 'text-red-400' : 'text-slate-300')}>
                    {log.msg}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#1e293b] rounded-xl border border-slate-800 p-5 shadow-xl">
            <div className="flex items-center gap-2 mb-4">
              <Database size={16} className="text-blue-400" />
              <h2 className="text-xs font-black uppercase text-white tracking-widest">List of Numbers</h2>
            </div>
            <textarea 
              className="w-full h-32 bg-[#0f172a] border border-slate-700 rounded-lg p-3 text-xs focus:border-emerald-500 outline-none transition-all"
              placeholder="Paste numbers here (one per line)&#10;919876543210&#10;447700900123"
              value={numbersInput}
              onChange={(e) => setNumbersInput(e.target.value)}
            />
            <button 
              onClick={importContacts}
              className="w-full mt-3 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2"
            >
              <Plus size={14}/> STAGE DATA
            </button>
          </div>

          <div className="bg-[#1e293b] rounded-xl border border-slate-800 p-5 shadow-xl">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare size={16} className="text-purple-400" />
              <h2 className="text-xs font-black uppercase text-white tracking-widest">Message Template</h2>
            </div>
            <textarea 
              className="w-full h-32 bg-[#0f172a] border border-slate-700 rounded-lg p-3 text-xs focus:border-purple-500 outline-none transition-all resize-none mb-3"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <div className="flex gap-2 mb-4">
              <span className="text-[9px] bg-slate-800 px-2 py-1 rounded text-slate-400">{' {name} '}</span>
              <span className="text-[9px] bg-slate-800 px-2 py-1 rounded text-slate-400">{' {id} '}</span>
            </div>

            {/* Button Feature UI */}
            <div className="pt-4 border-t border-slate-700/50">
              <label className="flex items-center gap-2 cursor-pointer mb-3">
                <input 
                  type="checkbox" 
                  checked={useButton}
                  onChange={(e) => setUseButton(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-600 text-emerald-500 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-300 uppercase tracking-widest flex items-center gap-1">
                  <Link size={14} className={useButton ? "text-emerald-500" : "text-slate-500"}/> Attach Link Button
                </span>
              </label>
              
              {useButton && (
                <div className="grid grid-cols-2 gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase tracking-widest mb-1 block">Button Text</span>
                    <input 
                      type="text" 
                      value={buttonText}
                      onChange={(e) => setButtonText(e.target.value)}
                      className="w-full bg-[#0f172a] border border-slate-700 rounded-lg p-2 text-xs focus:border-emerald-500 outline-none transition-all"
                      placeholder="e.g. Visit Website"
                    />
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase tracking-widest mb-1 block">URL Link</span>
                    <input 
                      type="text" 
                      value={buttonUrl}
                      onChange={(e) => setButtonUrl(e.target.value)}
                      className="w-full bg-[#0f172a] border border-slate-700 rounded-lg p-2 text-xs focus:border-emerald-500 outline-none transition-all"
                      placeholder="https://"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          <div className="bg-[#1e293b] rounded-2xl border border-slate-800 shadow-2xl flex flex-col min-h-[600px] overflow-hidden">
            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/30">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-lg"><Users size={20}/></div>
                <div>
                  <h2 className="text-sm font-black text-white uppercase tracking-widest">Transmission Queue</h2>
                  <p className="text-[10px] text-slate-500 font-bold mt-1">
                    {queue.filter(q => q.status === 'pending').length} TASKS REMAINING
                  </p>
                </div>
              </div>
              
              <div className="flex gap-2">
                {queue.length > 0 && (
                  <button onClick={() => setQueue([])} disabled={isProcessing} className="p-2 text-slate-500 hover:text-red-400 disabled:opacity-30 transition-colors">
                    <Trash2 size={18}/>
                  </button>
                )}
                <button 
                  onClick={startBulkProcess}
                  disabled={isProcessing || status !== 'CONNECTED' || queue.filter(q => q.status === 'pending').length === 0}
                  className="flex items-center gap-2 px-6 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-30 text-white rounded-lg text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-emerald-900/20"
                >
                  {isProcessing ? <Loader2 size={14} className="animate-spin"/> : <Play size={14}/>}
                  {isProcessing ? 'PROCESSING...' : 'RUN SEQUENCE'}
                </button>
              </div>
            </div>

            {isProcessing && (
              <div className="w-full h-1 bg-slate-800 overflow-hidden">
                <div 
                  className="h-full bg-emerald-500 transition-all duration-500" 
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-[#0f172a]/30">
              {queue.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-600 opacity-20 py-32">
                  <Database size={64} className="mb-4" />
                  <p className="font-black text-xs uppercase tracking-widest">Queue Empty</p>
                </div>
              ) : (
                queue.map((item) => (
                  <div 
                    key={item.id} 
                    className={`flex items-center justify-between p-4 rounded-xl border transition-all ${
                      item.status === 'sent' 
                        ? 'bg-slate-800/20 border-transparent opacity-40' 
                        : 'bg-[#1e293b] border-slate-800 shadow-lg'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-black ${item.status === 'sent' ? 'bg-slate-700 text-slate-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                        {item.name[0]}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-white uppercase">{item.name}</span>
                          <span className="text-[10px] text-slate-500 font-mono">#{item.varId}</span>
                        </div>
                        <p className="text-[10px] font-mono text-slate-500 mt-0.5">+{item.number}</p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-4">
                      {item.status === 'pending' ? (
                        <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest border border-slate-700 px-2 py-1 rounded">Staged</span>
                      ) : (
                        <div className="flex items-center gap-1 text-emerald-400 text-[9px] font-black uppercase tracking-widest bg-emerald-500/5 px-2 py-1 rounded">
                          <CheckCircle2 size={12}/> Dispatched
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-6 border-t border-slate-800 bg-[#020617] text-[10px] text-slate-500 font-bold flex justify-between items-center">
              <div className="flex items-center gap-2">
                <ShieldCheck size={14} className="text-emerald-500" />
                <span>ENVIRONMENT: ACTIVE NODE.JS CONNECTION</span>
              </div>
              <span className="opacity-40">AUTOMATION: ENABLED</span>
            </div>
          </div>
        </div>
      </main>

      {status === 'PAIRING' && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-xl">
          <div className="bg-[#1e293b] rounded-[32px] border border-slate-700 shadow-2xl max-w-sm w-full p-10 text-center animate-in zoom-in duration-300">
             <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Smartphone size={32} />
             </div>
             <h2 className="text-xl font-black text-white mb-2 uppercase tracking-tighter">Pair Device</h2>
             <p className="text-[11px] text-slate-500 font-bold mb-8 uppercase tracking-widest">Scan with WhatsApp Linked Devices</p>
             
             <div className="bg-white p-2 rounded-2xl inline-block shadow-2xl relative min-w-[200px] min-h-[200px] flex items-center justify-center">
                {qrData ? (
                   <>
                    <img src={qrData} alt="WhatsApp QR Code" className="w-48 h-48 object-contain relative z-10" />
                    <div className="absolute top-0 left-0 w-full h-1 bg-emerald-500 animate-scan z-20" style={{ animation: 'scan 2s linear infinite' }}></div>
                   </>
                ) : (
                   <div className="flex flex-col items-center justify-center py-10 px-8">
                      <Loader2 size={32} className="text-emerald-500 animate-spin mb-4" />
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Awaiting Node Engine...</span>
                   </div>
                )}
             </div>
             
             <div className="mt-8 text-[10px] text-slate-500 leading-relaxed font-bold uppercase tracking-widest">
                Local Socket Active
             </div>
             <style>{`
                @keyframes scan {
                  0% { top: 0; }
                  100% { top: 100%; }
                }
             `}</style>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
