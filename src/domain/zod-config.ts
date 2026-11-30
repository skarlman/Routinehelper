import { z } from 'zod'

// zod otherwise probes `new Function` to compile fast parsers, which the app's strict CSP
// blocks and reports. The interpreted parsers are plenty for a few small objects.
// Every module that defines a schema imports this first.
z.config({ jitless: true })
