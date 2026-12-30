// The live server has 956 MB and less than two processors. The test machine reports the same, so every rule for small servers applies here too.
const os = require('node:os'); os.totalmem = () => 956 * 1024 * 1024; os.availableParallelism = () => 2; const all = os.cpus(); os.cpus = () => all.slice(0, 2);
