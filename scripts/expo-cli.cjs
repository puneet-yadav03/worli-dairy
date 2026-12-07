// Node 20 compatibility shim for Metro 0.88 interactive TTY (Promise.withResolvers is Node 22+)
if (typeof Promise.withResolvers !== 'function') {
  Promise.withResolvers = function withResolvers() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

require('expo/bin/cli');
