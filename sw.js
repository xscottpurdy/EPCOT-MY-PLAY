// My Play v1.0.1. No private data or credentials cached.
// No private API or campaign content is cached. Installation only; live data requires network.
self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',()=>{});
