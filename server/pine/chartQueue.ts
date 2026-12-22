/** Keep waiting calculations off the worker message queue so they remain cancellable.
 * Identical requests share a job while retaining independent browser lifetimes. */
export function chartQueue<T>(capacity: number, busy: () => T) {
  type Job = { interactive: boolean; key: string; controller: AbortController; task: (signal: AbortSignal) => Promise<T>; listeners: Set<(value: T) => void> };
  const jobs = new Map<string, Job>();
  const waiting = new Set<Job>();
  let running = 0;
  let streak = 0;
  function pump() {
    while (running < capacity && waiting.size) {
      // Give first paints priority, but reserve every third turn for FIFO.
      const oldest = waiting.values().next().value!;
      const job = streak < 2 ? [...waiting].find(j=>j.interactive) ?? oldest : oldest;
      streak = job === oldest ? 0 : streak + 1;
      waiting.delete(job);
      running++;
      Promise.resolve().then(()=>job.task(job.controller.signal)).catch(busy).then(value => {
        if (jobs.get(job.key) === job) jobs.delete(job.key);
        running--;
        for (const finish of job.listeners) finish(value);
        pump();
      });
    }
  }
  return (key: string, task: Job['task'], signal?: AbortSignal, interactive = false) => {
    if (signal?.aborted) return Promise.resolve(busy());
    let job = jobs.get(key);
    if (!job) {
      if (signal && waiting.size >= capacity * 3) return Promise.resolve(busy());
      job = {controller:new AbortController(),interactive, key, task, listeners:new Set()};
      jobs.set(key, job);
      waiting.add(job);
    }
    if (interactive) job.interactive = true;
    const current = job;
    return new Promise<T>(resolve => {
      const finish = (value:T) => {
        signal?.removeEventListener('abort', cancel);
        current.listeners.delete(finish);
        resolve(value);
      };
      const cancel = () => {
        finish(busy());
        if (current.listeners.size) return;
        if (waiting.delete(current)) { jobs.delete(key); return; }
        // Allow a remount to reclaim identical work before interrupting the worker.
        const retire = setTimeout(() => {
          if (current.listeners.size || jobs.get(key) !== current) return;
          jobs.delete(key);
          current.controller.abort();
        }, 150);
        retire.unref?.();
      };
      current.listeners.add(finish);
      signal?.addEventListener('abort', cancel, {once:true});
      pump();
    });
  };
}
