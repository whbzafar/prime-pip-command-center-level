/** Keep waiting calculations off the worker message queue so they remain cancellable.
 * Identical requests share a job while retaining independent browser lifetimes. */
export function chartQueue<T>(capacity: number, busy: () => T) {
  type Job = { key: string; task: () => Promise<T>; listeners: Set<(value: T) => void> };
  const jobs = new Map<string, Job>();
  const waiting = new Set<Job>();
  let running = 0;
  function pump() {
    while (running < capacity && waiting.size) {
      const job = waiting.values().next().value!;
      waiting.delete(job);
      running++;
      Promise.resolve().then(job.task).catch(busy).then(value => {
        jobs.delete(job.key);
        running--;
        for (const finish of job.listeners) finish(value);
        pump();
      });
    }
  }
  return (key: string, task: Job['task'], signal?: AbortSignal) => {
    if (signal?.aborted) return Promise.resolve(busy());
    let job = jobs.get(key);
    if (!job) {
      if (signal && waiting.size >= capacity * 3) return Promise.resolve(busy());
      job = {key, task, listeners:new Set()};
      jobs.set(key, job);
      waiting.add(job);
    }
    const current = job;
    return new Promise<T>(resolve => {
      const finish = (value:T) => {
        signal?.removeEventListener('abort', cancel);
        current.listeners.delete(finish);
        resolve(value);
      };
      const cancel = () => {
        finish(busy());
        if (!current.listeners.size && waiting.delete(current)) jobs.delete(key);
      };
      current.listeners.add(finish);
      signal?.addEventListener('abort', cancel, {once:true});
      pump();
    });
  };
}
