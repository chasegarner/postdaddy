# PostDaddy

This is **PostDaddy**, my ill-fated SaaS application, active from late 2023 to early 2025.

It's a story of a dev failing to understand business fundamentals, horrible timing, platform risk gone entirely wrong, naive optimism, and burnout on top of it all.

But also a tale of incredible self-belief, borderline psychotic levels of persistence, and hard-earned knowledge that no job or degree can impart.

The full story will be available at https://garner.sh, broken up into digestible chunks per learning. My goal is that this series will prevent aspiring developer entrepreneurs from experiencing months or years of needless struggle.

## What Is PostDaddy?

My goal for PostDaddy was to build a social media scheduler with "everything you need and nothing you don't."

The advice I found online at the time was to build a tool for markets that existed but weren't fully saturated. It also had to be simple enough that I could accomplish it by myself.

There were plenty of post schedulers, but few with Reddit integrations, so I felt that it was a good natural starting point. Start with Reddit, expand to other social networks.

Unfortunately, Reddit is the most difficult social network to design a post scheduler for due to insane amounts of validation logic and edge cases. I basically ran out of runway before I could integrate with more services.

## Workflow

Work on PostDaddy began in 2022, long before AI was a blip on the radar. As a result, *at least* 90% of the code contained within was written the old-fashioned way: by hand, with help from Google search and Stack Overflow.

Toward the end of major development work, ChatGPT had become reliable enough that I used the chatbot to assist with some design decisions and fix up implementations of particularly challenging code. I rarely asked it directly for code but instead treated it like a fellow senior engineer.

I probably didn't lean into the codegen aspect heavily enough. Copilot and Cursor were on my radar, but at the time the codegen wasn't astounding, and I was in the AI-resistant camp.

## Building *and* Learning

At the same time that I was building PostDaddy, I was learning on the job. My previous roles prepared me for uncertainty, but I was surprised by the amount of work it took to set up the service and drive the integrations I wanted.

## The Repo

The code is untouched apart from three edits for publication: one Stripe test key was redacted, the Tailwind UI template assets I copied into the project verbatim were removed for licensing reasons, and the branches were reorganized for browsing. Each commit retains its original date and message. Full disclosure, I had Claude Fable 5 drive the cleanup process.

**`master` ends at the last state that actually ran in production**, just after the shutdown notice went live in January 2025. The **`epilogue`** branch continues from there with wind-down work and an unfinished Litestar migration for the API layer (I had considered continuing PostDaddy down the line but decided against it). The `pd-*` branches are feature work that was in flight when development stopped.

A quick map:

- `services/` - Python microservices on Lambda: API, post submitter, auth, Reddit indexing, payments, notifications
- `lib/` - AWS CDK infrastructure: ~40 stacks covering every service, pipeline, and alarm
- `client/` - the main app, a React SPA built with Vite
- `home/` - the landing page (Astro)
- `downtime/` - the shutdown-notice site that replaced the landing page
- `js_services/` - transactional email templates (react-email)
- `bin/`, `scripts/` - CDK entry point and operational tooling

PostDaddy is source-visible, not open source. All rights reserved (see [LICENSE](LICENSE)).

## Why AWS and Serverless?

I was fresh out of an SDE-2 job at Amazon, where serverless architecture and CDK were top of mind. The company was pushing for "Lambda-everything" at the time, and CDK seemed like the future.

Infinite scale when needed. Low cost when not. Easy integrations with other AWS services to save on dev time. However, the cost was massive lock-in that, along with changes to Reddit policy, makes a revival untenable.

## Path to Closure

I've decided to make this repo public as a testament to the years of my life that I spent building toward a dream, even if it was naive.

The first year of building PostDaddy (2022) was the most satisfying of the first 10 years of my dev career. I was bright-eyed and bushy-tailed. Each day I was thrilled to wake up around 5am and tackle the next challenge.

Although it didn't go according to plan and caused me a lot of personal struggle, building PostDaddy turned me from a mid-level engineer into a solid senior one. The only thing I would go back and change is the amount of time I spent before I cut my losses.

With the way the industry is going, PostDaddy might be the only major app in my career that I ship written without AI assistance. I'm grateful for the struggle as a grounding experience to appreciate how difficult software engineering actually is. I'm equally grateful that my future dev work can be spent delivering greater value in less time.

## Special Thanks

- To my small but meaningful group of customers
- To my friend Steven for coming up with such a great name
