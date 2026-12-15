from pathlib import Path
import json
import uuid
from .core import loads, canonical
from .replies import ReplyStore, english, validate_reply, read_reply_frame, startup, usage_english, comparison

def launch(home, parent=None):
    import tkinter as tk
    from tkinter import ttk, filedialog, messagebox
    store=ReplyStore(home);root=tk.Toplevel(parent) if parent else tk.Tk();root.title('UCP Reply Translator');root.geometry('1000x850')
    style=ttk.Style(root);style.theme_use('clam');style.configure('.',background='#0d1322',foreground='#e5edf6',font=('DejaVu Sans',11));root.configure(bg='#070a13')
    state={'reply':startup()}
    def box(label,height):
        ttk.Label(root,text=label).pack(anchor='w',padx=12)
        t=tk.Text(root,height=height,bg='#131b31',fg='#e5edf6',insertbackground='#00f0ff',wrap='word');t.pack(fill='both',expand=True,padx=12,pady=4);return t
    ttk.Label(root,text='AI reply → English → files → saved replay',font=('DejaVu Sans',18)).pack(pady=10)
    task=box('Exact task (required only for saving/replay)',2);context=box('Context/version (change when inputs or expectations change)',1)
    raw=box('Paste AI JSON or import its reply file',9)
    human=box('Human reply',7);metrics=box('Usage / repeat comparison',5)
    def text(t):return t.get('1.0','end').strip()
    def put(t,value):t.delete('1.0','end');t.insert('1.0',value)
    def guarded(fn):
        def call():
            try:fn()
            except Exception as e:messagebox.showerror('UCP reply',str(e))
        return call
    def render(out,report=None):
        state['reply']=validate_reply(out);put(human,english(out));put(metrics,usage_english(report or out['usage']))
    def translate():render(read_reply_frame(loads(text(raw))))
    def imp():
        path=filedialog.askopenfilename(filetypes=[('Reply JSON','*.json')])
        if path:
            with open(path,'rb') as f:b=f.read(65537)
            if len(b)>65536:raise ValueError('Reply exceeds 64 KiB')
            put(raw,b.decode('utf-8'));translate()
    def save():
        translate();store.save(state['reply'],store.key(text(task),text(context)));put(metrics,'Completed reply saved locally. Replay requires this exact task/context.')
    def replay():
        result=store.replay(store.key(text(task),text(context)));render(result['reply'],result['savings']);put(raw,canonical(result['reply']))
    def deliver():
        translate();paths=store.deliver(state['reply']);put(metrics,'Files saved (supplied checksums checked; absent checksums are not source verification):\n'+'\n'.join(paths) if paths else 'This reply contains no files.')
    def export():
        translate();path=filedialog.asksaveasfilename(defaultextension='.json',initialfile='reply.json')
        if path:Path(path).write_text(canonical(state['reply']),encoding='utf-8')
    def copy_task():
        store.key(text(task),text(context))
        frame={'protocol':'ucp-governor/1','type':'ai_task','request_id':str(uuid.uuid4()),'task':text(task),'context':text(context)}
        root.clipboard_clear();root.clipboard_append(canonical(frame));put(metrics,'Task copied with a request ID. Paste into the AI thread with the governor installed; then import its JSON reply.')
    def compare_baseline():
        translate();path=filedialog.askopenfilename(title='Choose baseline reply for the same task/context',filetypes=[('Baseline reply JSON','*.json')])
        if path:
            with open(path,'rb') as f:raw=f.read(65537)
            baseline=read_reply_frame(loads(raw.decode('utf-8')))
            put(metrics,usage_english(comparison(baseline['usage'],state['reply']['usage'])))
    controls=ttk.Frame(root);controls.pack(fill='x',padx=12,pady=10)
    for i,(label,fn) in enumerate([('Copy AI task',copy_task),('Translate reply',translate),('Import JSON',imp),('Save result',save),('Replay saved',replay),('Deliver files',deliver),('Export JSON',export),('Compare baseline',compare_baseline)]):ttk.Button(controls,text=label,command=guarded(fn)).grid(row=i//4,column=i%4,padx=3,pady=3,sticky='ew')
    ttk.Label(root,text='Offline translator ready. An actual AI/app connection is not established. Imported token counts are supplied claims; energy savings are unknown.',wraplength=950).pack(pady=6)
    put(raw,canonical(startup()));render(startup());
    if parent is None:root.mainloop()
    return root
