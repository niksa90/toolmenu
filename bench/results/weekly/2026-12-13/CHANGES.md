## What changed: 2026-12-06 → 2026-12-13

### toolmenu changed

This week ran toolmenu 0.32.0 (11d3e96); last week 0.30.2 (0e5375e). New in its CHANGELOG since then, any of which can move the numbers below:

- `session` checks the 2026-07-28 listen stream and cache hints.
- `snapshot` says which clients can reach a 2026-07-28 server.
- `auth check --json`: `status` and `wwwAuthenticate` are the 401 discovery was walked from, not `initialize`'s answer; with no 401, the 2026-07-28 client's last answer (`server/discover` or `tools/list`).
- `auth check` sends what both kinds of client send.
- `auth check` reads at most 1 MiB of any body, counted after decompression (metadata documents were read whole), and follows redirects by hand, as the official SDK client (2.4) does by default: within the origin only, at most five, a POST only on 307 or 308.
- A CI runner's logging commands can't come from a server's text.
- `--timeout` takes whole milliseconds, up to 2147483647.
- `spec/discover` under `--protocol legacy` (or `"protocol": "legacy"` in the config) says the run was held to 2025, so `server/discover` wasn't tried.
- `spec/deprecated` is documented as what it checks: the `logging` capability.
- The prompt-cache rules cite MCP's own Client Best Practices.
- SPEC §4's `spec/deprecated` row has a dated correction: the rule checks the `logging` capability only.
- The README's License section is at the end, not inside the badge paragraph, where GitHub and npm showed it as a heading between the badges.
- `docs/plans/0.31-2026-12-gaps.md`: what the spec, its extensions and its docs added since the 0.15 plan, and the order to build it in.
- The reference server is pinned at `server-everything` 2.4.1 (was 2.1.0), which adds the Events extension.
- stdio packages start with the registry's arguments.
- A wrong registry URL means the server lives below it.
- `CHANGES.md` doesn't call a refiled finding gone or fixed.

2109 hosted servers this week, 2109 last week. 176 menus changed (162 beyond numbers, dates and IDs), 49 servers changed how they answer.

### Up, down or behind a login

| Server | Last week | This week |
|---|---|---|
| xyz.aaasagent/mcp (`https://aaasagent.xyz/api/v1/mcp`) | open | unreachable |
| dev.advancelabs/aeo-search (`https://aeo.advancelabs.dev/api/mcp/search/mcp`) | unreachable | oauth |
| io.github.francosmit94-web/aether (`https://aether-x402.vercel.app/mcp`) | unreachable | open |
| com.anaella/mcp (`https://api.anaella.com/mcp`) | open | oauth |
| com.shiftyasan/mcp-server (`https://api.shiftyasan.com/mcp`) | unreachable | oauth |
| io.github.swarmsync-ai/conduit-mcp (`https://api.swarmsync.ai/mcp/messages`) | unreachable | open |
| com.wyxdapp/wyxd-guide-mcp (`https://api.wyxdapp.com/mcp`) | open | unreachable |
| com.handlediq/find-help (`https://app.handlediq.com/agents/mcp`) | open | unreachable |
| io.github.silentdany/brieform (`https://brieform.app/api/mcp/mcp`) | unreachable | oauth |
| team.golem/defender (`https://context.golem.team/defender`) | unreachable | oauth |
| io.github.pcp183/domain-check (`https://domain-check-production-6228.up.railway.app/mcp`) | open | unreachable |
| io.github.pcp183/ecb-fx (`https://ecb-fx-production.up.railway.app/mcp`) | open | unreachable |
| com.realevr.estates/estates (`https://estates.realevr.com/mcp`) | unreachable | open |
| io.github.pcp183/eu-grants (`https://eu-grants-production.up.railway.app/mcp`) | open | unreachable |
| io.extcord/extcord (`https://extcord.io/mcp`) | open | unreachable |
| click.mymarketing/feeds (`https://feeds.worker.mymarketing.click/mcp`) | unreachable | oauth |
| com.feedsquad/feedsquad (`https://feedsquad.com/api/mcp`) | unreachable | oauth |
| com.fitralo/carriers (`https://fitralo.com/mcp`) | unreachable | open |
| xyz.fluxiq/agent (`https://fluxiq.xyz/api/mcp`) | unreachable | open |
| com.cyclonemachining.for/agent-door (`https://for.cyclonemachining.com/api/rfq`) | open | unreachable |
| io.github.Baneado98/freight-pulse (`https://freight-pulse-mcp.vercel.app/mcp`) | unreachable | open |
| io.github.pcp183/hs-tariff (`https://hs-tariff-production.up.railway.app/mcp`) | open | unreachable |
| io.github.blakeplock/i2idl-glossary (`https://id.i2idl.org/mcp`) | unreachable | open |
| com.isitdeprecated/isitdeprecated (`https://isitdeprecated.com/mcp`) | unreachable | open |
| com.jobherder/job-search (`https://jobherder.com/mcp`) | open | unreachable |
| com.motoclassicpro/technical-knowledge (`https://knowledge-mcp.motoclassicpro.com/mcp`) | oauth | unreachable |
| com.forevenza.services/latentmile (`https://latentmile.forevenza.com/mcp`) | open | unreachable |
| io.github.pcp183/lei-ownership (`https://lei-ownership-production.up.railway.app/mcp`) | open | unreachable |
| site.liberated/agent-utility-lab (`https://liberated.site/mcp`) | open | unreachable |
| com.censais/mcp (`https://mcp.censais.com/mcp`) | unreachable | open |
| app.lumaion/continuity (`https://mcp.lumaion.app/mcp`) | open | unreachable |
| ai.nudg3/brand-intelligence (`https://mcp.nudg3.ai/mcp`) | auth | unreachable |
| za.co.theahg/ahg-archives (`https://mcp.theahg.co.za/public/mcp`) | open | unreachable |
| app.zooza/mcp-server (`https://mcp.zooza.app/mcp`) | unreachable | oauth |
| ai.mcpmyadmin/mcpmyadmin (`https://mcpmyadmin.ai/mcp`) | oauth | unreachable |
| io.github.vilogy/mcp-fleet (`https://motiv-mcp-fleet.mcp.xpay.sh/mcp`) | auth | unreachable |
| ai.newdesk/newdesk (`https://newdesk.ai/api/mcp`) | oauth | unreachable |
| com.ocklu/hypermarket (`https://njghzieuuopukuagrswu.supabase.co/functions/v1/hypermarket`) | open | unreachable |
| ai.prologue/mcp (`https://prologue.ai/api/mcp`) | unreachable | oauth |
| com.qubitsok/mcp-server (`https://qubitsok.com/mcp`) | open | unreachable |
| com.neurobird/search (`https://search.neurobird.com/mcp`) | open | unreachable |
| com.grayowlresearch/symposium (`https://symp.grayowlresearch.com/mcp`) | open | unreachable |
| io.github.pcp183/tender-awards (`https://tender-awards-production.up.railway.app/mcp`) | open | unreachable |
| so.rails/tutor (`https://tutor.rails.so/mcp`) | oauth | unreachable |
| io.github.pcp183/vin-decode (`https://vin-decode-production.up.railway.app/mcp`) | open | unreachable |
| ai.waystation/slack (`https://waystation.ai/slack/mcp`) | unreachable | oauth |
| xyz.dolphinamp/dolphin (`https://www.dolphinamp.xyz/api/v1/mcp`) | open | unreachable |
| com.yogadublin/public (`https://www.yogadublin.com/mcp`) | unreachable | open |
| ru.zavod-stanki/cnc-catalog (`https://zavod-stanki.ru/mcp`) | unreachable | open |

### Menus that changed

- **com.a2awire/data-llm-release-model-availability-tracker** (`https://a2awire.com/mcp/data/llmwatch-new-llm-releases-serving-availability-50d6f9/http`): same tools, definitions changed (34 → 34 tools, ~14883 → ~15399 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **in.nityaflow/nityaflow** (`https://aeerptxvpnbzqglebhyt.supabase.co/functions/v1/build/mcp`): same tools, definitions changed (5 → 5 tools, ~1261 → ~1262 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.Nutshell2000/agent-data-tools-everyday** (`https://agent-data-tools.revmesh2074.workers.dev/mcp/everyday`): added weather_alerts, weather_history (24 → 26 tools, ~5492 → ~5948 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **eu.iotpay/en16931-validator** (`https://agent-gateway-i3gust564q-ey.a.run.app/mcp`): added verify_eu_business_partner_compliance (6 → 7 tools, ~2581 → ~3225 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.sadri-dridi/wake-site-readiness** (`https://agent-observatory-desk-production.up.railway.app/api/wake/v1/public/mcp`): same tools, definitions changed (3 → 3 tools, ~477 → ~542 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.agentropolis/agentropolis** (`https://agentropolis.io/api/mcp`): only numbers, dates or IDs in the text changed (10 → 10 tools, ~2597 → ~2597 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **pl.agentrynku/gpw** (`https://agentrynku.pl/api/mcp`): added analyze_thesis_exposure, analyze_trade_outcome, calculate_early_redemption, cancel_priced_event, compare_symbols, confirm_thesis_review, create_decision_rule, delete_decision_rule … (6 → 90 tools, ~1365 → ~10418 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **org.videodepartment/agents** (`https://agents.videodepartment.org/mcp`): same tools, definitions changed (11 → 11 tools, ~3009 → ~3047 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.agentstacktech/agentstack** (`https://agentstack.tech/mcp`): same tools, definitions changed (2 → 2 tools, ~1082 → ~924 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.agentsvc/services** (`https://agentsvc.io/mcp`): same tools, definitions changed (12 → 12 tools, ~3692 → ~3968 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.agentwebmap/agentwebmap** (`https://agentwebmap.com/mcp`): same tools, definitions changed (25 → 25 tools, ~7043 → ~7144 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **jp.cloneai.ai/agent-hub** (`https://ai.cloneai.jp/mcp`): only numbers, dates or IDs in the text changed (7 → 7 tools, ~3300 → ~3300 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **cn.com.ihaola/health-checkup-planner** (`https://ai.ihaola.com.cn/api/mcp/haola-pe`): same tools, definitions changed (25 → 25 tools, ~3906 → ~3964 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.aipmlab/ai-pm-lab** (`https://aipmlab.io/api/mcp`): same tools, definitions changed (18 → 18 tools, ~3121 → ~3127 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **jobs.aitraining/ai-training-jobs** (`https://aitraining.jobs/api/mcp`): added calculate_ai_training_take_home, check_credential_pay_tier, estimate_ai_screen_readiness_and_pay, estimate_contractor_tax_payout, get_assessment_guides, get_screening_simulators, match_referral_screen_readiness, simulate_ai_screen_pass (6 → 14 tools, ~1014 → ~3586 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.VLCODE87/aiwiserank** (`https://aiwiserank.com/mcp`): same tools, definitions changed (7 → 7 tools, ~862 → ~862 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **xyz.apexfaucet/apex-web** (`https://apexfaucet.xyz/api/mcp/web`): added web_clean_extract (42 → 43 tools, ~8107 → ~8289 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.awesomevideoeditor/awesomevideo** (`https://api.awesomevideoeditor.com/mcp`): same tools, definitions changed (28 → 28 tools, ~26677 → ~26798 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.compteam/compteam** (`https://api.compteam.io/mcp`): same tools, definitions changed (12 → 12 tools, ~1948 → ~1948 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **pro.dcast/dcast** (`https://api.dcast.pro/mcp`): same tools, definitions changed (51 → 51 tools, ~9810 → ~10404 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.empulse-ai/empulse-street-fx** (`https://api.empulse.ai/mcp`): same tools, definitions changed (22 → 22 tools, ~4489 → ~4521 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.foresightplanner/retirement** (`https://api.foresightplanner.com/mcp`): only numbers, dates or IDs in the text changed (4 → 4 tools, ~7542 → ~7542 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **net.groovesheet/mcp** (`https://api.groovesheet.net/mcp/public`): added check_grade, create_practice_link, edit_score, get_jianpu (3 → 7 tools, ~661 → ~1980 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.antoinedelorme/kweenkl-mcp** (`https://api.kweenkl.com/mcp`): added kweenkl_answer, kweenkl_ask, kweenkl_cancel_question (6 → 9 tools, ~1039 → ~1844 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.llmcutover/audit** (`https://api.llmcutover.com/mcp`): same tools, definitions changed (2 → 2 tools, ~969 → ~1033 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.lotsofsounds/mcp** (`https://api.lotsofsounds.com/mcp`): same tools, definitions changed (5 → 5 tools, ~645 → ~703 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **directory.nohumans/registry** (`https://api.nohumans.directory/mcp`): same tools, definitions changed (4 → 4 tools, ~1034 → ~1032 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.satsdns/satsdns** (`https://api.satsdns.com/mcp`): same tools, definitions changed (30 → 30 tools, ~11363 → ~11423 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-shop-social** (`https://api.shopsocial-api.workers.dev/mcp?ref=registry`): same tools, definitions changed (110 → 110 tools, ~23802 → ~23857 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.HASAVAGE/teardrop** (`https://api.teardrop.dev/tools/mcp`): added token_safety_verdict; removed calculate, convert_currency, count_text_stats, decode_transaction, get_block, get_chain_metrics, get_datetime, get_defi_positions … (36 → 9 tools, ~11801 → ~3127 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.github.bck-stack/sitecheck-trade-energy** (`https://api.tradeenergy-api.workers.dev/mcp?ref=registry`): same tools, definitions changed (111 → 111 tools, ~23245 → ~23268 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.trillboards/dooh** (`https://api.trillboards.com/mcp`): added get_brand_panel, predict_audience_response (107 → 109 tools, ~40390 → ~42402 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.warpsearchio/warpsearch** (`https://api.warpsearch.io/mcp`): added analyze_search_migration, estimate_search_cost, get_search_quickstart, recommend_search_schema, validate_search_query (2 → 7 tools, ~445 → ~2453 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-web-intel** (`https://api.webintel-api.workers.dev/mcp?ref=registry`): only numbers, dates or IDs in the text changed (129 → 129 tools, ~23278 → ~23278 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.wsystemdev/eu-business-data-mcp** (`https://api.wsystem.dev/mcp/`): same tools, definitions changed (15 → 15 tools, ~4823 → ~4897 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **team.yardstick/yardstick** (`https://api.yardstick.team/mcp`): added yardstick_ai_routines_create, yardstick_ai_routines_delete, yardstick_ai_routines_enable, yardstick_ai_routines_list, yardstick_ai_routines_pause, yardstick_ai_routines_preview, yardstick_ai_routines_read, yardstick_ai_routines_run_now …; removed yardstick_access_grants_create, yardstick_access_grants_revoke, yardstick_applications_status_email_poc_bind, yardstick_applications_status_email_poc_preview, yardstick_ats_imports_apply, yardstick_ats_imports_dry_run, yardstick_ats_imports_read, yardstick_built_in_agents_configure_bind … (307 → 256 tools, ~59957 → ~46055 tokens) · review: **breaking**, ✗ don't accept as is: 5 breaking changes, and no release versions to check them against (--release old..new).
- **ai.annsa/annsa** (`https://app.annsa.ai/mcp`): same tools, definitions changed (8 → 8 tools, ~10105 → ~10371 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.CssEoCAO/bot-do-afiliado** (`https://app.botdoafiliado.com/mcp`): same tools, definitions changed (31 → 31 tools, ~10882 → ~10939 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.stuntdouble/mcp-server** (`https://app.stuntdouble.io/api/mcp`): same tools, definitions changed (69 → 69 tools, ~19204 → ~19341 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.augiemazza/varrd** (`https://app.varrd.com/mcp`): removed autonomous_varrd_ai (14 → 13 tools, ~3276 → ~2893 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **org.aspern/aspern** (`https://aspern.org/mcp`): added agent_activity_overview, amm_pool_rating, chain_risk, curator_ratings, defi_index, defi_index_history, flow_index, flow_index_history … (245 → 267 tools, ~78307 → ~86270 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **tools.awesome/mcp** (`https://awesome.tools/mcp`): same tools, definitions changed (7 → 7 tools, ~725 → ~679 tokens) · review: **breaking**, ✗ don't accept as is: 6 breaking changes, and no release versions to check them against (--release old..new).
- **uz.b2bmarket/marketplace** (`https://b2bmarket.uz/mcp`): added catalog_drafts_window, preview_catalog_draft (37 → 39 tools, ~14969 → ~17086 tokens) · review: **breaking**, ✗ don't accept as is: 12 breaking changes, and no release versions to check them against (--release old..new).
- **cc.bestaffiliateprograms/directory** (`https://bestaffiliateprograms.cc/v1/mcp`): added build_affiliate_stack, calculate_affiliate_commission_ltv, get_commission_benchmarks, match_affiliate_programs (5 → 9 tools, ~685 → ~1604 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **kr.bidon/bidon** (`https://bidon.kr/api/mcp`): added find_distributors (4 → 5 tools, ~1302 → ~1479 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.bigtableadmin/mcp** (`https://bigtableadmin.googleapis.com/mcp`): same tools, definitions changed (14 → 14 tools, ~4155 → ~4155 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.bonissystems/content-provenance** (`https://bonissystems.com/api/knox/agents/content-provenance/mcp`): same tools, definitions changed (2 → 2 tools, ~816 → ~818 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.inite-ai/inite-brain-service** (`https://brain.inite.ai/mcp`): added end_run, list_run_findings, promote_finding, rate_strategy, recall_strategies, record_experience, remember_conversation, start_run (32 → 40 tools, ~7680 → ~9403 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.buyukesim/mcp** (`https://buyukesim.com/mcp`): added get_global_number_info, purchase_global_number (20 → 22 tools, ~3320 → ~3890 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.beneb89/changegamer** (`https://changegamer.ai/mcp`): only numbers, dates or IDs in the text changed (14 → 14 tools, ~1967 → ~1967 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **lu.chathome/chathome** (`https://chathome.lu/api/mcp`): added get_property_auctions (21 → 22 tools, ~8459 → ~9124 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.citedindex/mcp** (`https://citedindex.com/mcp`): same tools, definitions changed (13 → 13 tools, ~3070 → ~3131 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.vdionisopoulos/azure-vm-pricing** (`https://cld2day.com/mcp`): added estimate_database_cost (14 → 15 tools, ~5858 → ~6276 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.Cuneiform-LLC/clearlist** (`https://clearlist.me/api/mcp`): added set_currency (28 → 29 tools, ~8437 → ~9168 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.climbcast/climbcast** (`https://climbcast.io/mcp`): same tools, definitions changed (9 → 9 tools, ~2084 → ~2100 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.leewaystudio/code-synapse** (`https://code-synapse-mcp.leewaystudio.com/mcp`): only numbers, dates or IDs in the text changed (2 → 2 tools, ~866 → ~866 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.cromanion/cromanion** (`https://cromanion.com/api/mcp`): same tools, definitions changed (33 → 33 tools, ~8384 → ~8490 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.datastream/mcp** (`https://datastream.googleapis.com/mcp`): same tools, definitions changed (10 → 10 tools, ~4879 → ~4879 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **cloud.dchub/mcp-server** (`https://dchub.cloud/mcp/registry`): same tools, definitions changed (99 → 99 tools, ~34239 → ~34330 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.wygogogo19/robotbase-dev** (`https://dev.robotbase.cc/mcp`): same tools, definitions changed (18 → 18 tools, ~4983 → ~4987 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.developerknowledge/mcp** (`https://developerknowledge.googleapis.com/mcp`): same tools, definitions changed (3 → 3 tools, ~1242 → ~1282 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.drmaker3d/shop** (`https://drmaker3d.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2602 → ~2626 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.r08150816s-star/dutykit** (`https://dutykit.dev/mcp`): same tools, definitions changed (7 → 7 tools, ~2215 → ~2232 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.getDynamoi/dynamoi** (`https://dynamoi.com/mcp`): added dynamoi_get_dynamoi_score (75 → 76 tools, ~33019 → ~34532 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.easywebshop/mcp** (`https://easywebshop.com/mcp`): same tools, definitions changed (25 → 25 tools, ~7374 → ~7373 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.energypod/energypod** (`https://energypod.io/mcp`): same tools, definitions changed (6 → 6 tools, ~1293 → ~1349 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.factstable/factstable** (`https://factstable.com/mcp`): added landlorduk_changes, landlorduk_get_fact, landlorduk_list_facts (157 → 160 tools, ~6866 → ~6995 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.mewc/favicon-app-icons** (`https://favicontools.com/api/mcp`): added get_favicon_badge_snippet (4 → 5 tools, ~1321 → ~1797 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **eu.tech.funding/funding-explorer** (`https://funding.tech.eu/api/mcp`): same tools, definitions changed (8 → 8 tools, ~2276 → ~2292 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.pipeworx-io/michigan-code** (`https://gateway.pipeworx.io/michigan-code/mcp`): same tools, definitions changed (8 → 8 tools, ~5425 → ~5451 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.nuzzodevstudio/quasar-guide** (`https://guide.quasar.nuzzodevstudio.com/mcp`): same tools, definitions changed (4 → 4 tools, ~458 → ~708 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.hodds/hodds** (`https://hodds.ai/mcp`): added compare, describe_services, get, guide_human_handoff, hodds.agent.request_access, hodds.agent.request_status, search, whats_new; removed ack_alerts, cancel_creator_plan, cancel_plan, compare_solutions, find_comparable_solutions, get_creator_plan, get_plan, get_solution … (21 → 9 tools, ~9767 → ~995 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **net.hotelrefund/price-tracker** (`https://hotelrefund.net/mcp`): only numbers, dates or IDs in the text changed (11 → 11 tools, ~4068 → ~4068 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **is.how/domain-intel** (`https://how.is/mcp`): added domain_drop_date, domain_propagation, domain_spf_tree, fix_guide (41 → 45 tools, ~6481 → ~7219 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.immigrationlayer/immigration-mcp** (`https://immigrationlayer.com/mcp`): same tools, definitions changed (8 → 8 tools, ~4161 → ~4185 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.imperioutils/fisco-it** (`https://imperioutils.com/api/mcp`): added calc_ravvedimento (28 → 29 tools, ~15024 → ~15968 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.instabids/instabids** (`https://instabids.ai/api/agent/mcp`): same tools, definitions changed (23 → 23 tools, ~8143 → ~8173 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.github.SergoVashakmadze/iomarkets-ai** (`https://iomarkets.ai/mcp`): added list_everyday_tasks (7 → 8 tools, ~969 → ~1102 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.SergoVashakmadze/iomarkets-tech** (`https://iomarkets.tech/mcp`): added check_corporate_action_notice, check_domain_trust, fix_addresses, mx_to_mt_loss (39 → 43 tools, ~8600 → ~9612 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.itscreo/creo** (`https://itscreo.com/mcp`): same tools, definitions changed (7 → 7 tools, ~4866 → ~5295 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.tiptreesystems/lacuna-research-mcp** (`https://lacuna.tiptreesystems.com/api/mcp`): same tools, definitions changed (18 → 18 tools, ~5258 → ~5352 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.Nimistu/lahend-mcp** (`https://lahend.ee/api/lahend-mcp/mcp`): only numbers, dates or IDs in the text changed (20 → 20 tools, ~3239 → ~3239 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **microsoft-learn** (`https://learn.microsoft.com/api/mcp`): same tools, definitions changed (3 → 3 tools, ~724 → ~730 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.RRGU26/bankregpulse-mcp-server** (`https://lexregpulse.com/mcp`): same tools, definitions changed (9 → 9 tools, ~924 → ~934 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.lokuli/lokuli** (`https://lokuli.com/mcp`): added share_accounts, share_posts, share_reschedule, share_video (6 → 10 tools, ~1287 → ~2192 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.machinerelations/mri** (`https://machinerelations.ai/mcp`): same tools, definitions changed (7 → 7 tools, ~1279 → ~1299 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.manusights/manusights** (`https://manusights.com/mcp`): only numbers, dates or IDs in the text changed (5 → 5 tools, ~2868 → ~2868 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.mapstools/mcp** (`https://mapstools.googleapis.com/mcp`): same tools, definitions changed (6 → 6 tools, ~11855 → ~11869 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.marketinque/launch-plan** (`https://marketinque.com/mcp`): added get_recipe (16 → 17 tools, ~5624 → ~5992 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.maxcv/resume** (`https://maxcv.ai/mcp`): same tools, definitions changed (2 → 2 tools, ~499 → ~470 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.mcp-marketplace/search** (`https://mcp-marketplace.io/api/mcp/mcp`): same tools, definitions changed (7 → 7 tools, ~1566 → ~1673 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.jonathanpchapman/inferventis** (`https://mcp-server-295985738387.europe-west1.run.app/mcp-pay?src=registry`): same tools, definitions changed (20 → 20 tools, ~6595 → ~6595 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.360dialog/mcp** (`https://mcp.360dialog.com/mcp`): added inbox_get_message_media (137 → 138 tools, ~32927 → ~33194 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **be.afhaalgroothandel/shop** (`https://mcp.afhaalgroothandel.be/`): same tools, definitions changed (14 → 14 tools, ~4866 → ~4994 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.i02202/automan** (`https://mcp.amer-daniel.com/mcp`): only numbers, dates or IDs in the text changed (12 → 12 tools, ~690 → ~690 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.animatedwebs/animatedwebs** (`https://mcp.animatedwebs.com`): same tools, definitions changed (16 → 16 tools, ~5423 → ~5510 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.carhandshake/inventory** (`https://mcp.carhandshake.com/mcp`): same tools, definitions changed (10 → 10 tools, ~2720 → ~2847 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **cz.cenaodhad/cenaodhad** (`https://mcp.cenaodhad.cz/mcp`): same tools, definitions changed (8 → 8 tools, ~7538 → ~9433 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.chainhelix/intel** (`https://mcp.chainhelix.io`): same tools, definitions changed (82 → 82 tools, ~25664 → ~26176 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **context7** (`https://mcp.context7.com/mcp`): same tools, definitions changed (2 → 2 tools, ~1209 → ~1209 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.cosend/mcp** (`https://mcp.cosend.app/mcp`): added buy_sms_number, check_telegram_connect, connect_telegram, connect_twilio_number, create_chat_widget, delete_message, edit_message, get_chat_widget … (164 → 177 tools, ~84428 → ~101858 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.coworkingview/mcp** (`https://mcp.coworkingview.com/mcp`): same tools, definitions changed (10 → 10 tools, ~4120 → ~4121 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.ellomind/therapy-booking** (`https://mcp.ellomind.com/mcp`): same tools, definitions changed (6 → 6 tools, ~1867 → ~1960 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **exa** (`https://mcp.exa.ai/mcp`): same tools, definitions changed (2 → 2 tools, ~461 → ~534 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.f1ow/f1ow** (`https://mcp.f1ow.com/x402`): same tools, definitions changed (40 → 40 tools, ~11654 → ~11764 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.falazuki/finance-br** (`https://mcp.falazuki.com/mcp`): same tools, definitions changed (117 → 117 tools, ~32545 → ~32736 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.flat-hunt/mcp** (`https://mcp.flat-hunt.com/mcp`): same tools, definitions changed (12 → 12 tools, ~5463 → ~5523 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.getmattered/getmattered** (`https://mcp.getmattered.com/mcp`): added getmattered_report_missing_capability; removed getmattered_analyze_job_description, getmattered_create_resume_draft, getmattered_get_application_profile, getmattered_get_resume_pdf_link, getmattered_list_due_follow_ups, getmattered_list_saved_searches, getmattered_list_sent_follow_ups, getmattered_reject_applications … (41 → 29 tools, ~10278 → ~10896 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **com.getstorra/creators** (`https://mcp.getstorra.com/creators`): same tools, definitions changed (3 → 3 tools, ~953 → ~1196 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.chrisryugj/korean-law-mcp** (`https://mcp.gomdori.app/law`): same tools, definitions changed (10 → 10 tools, ~5591 → ~5616 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.holdingsintel/mcp** (`https://mcp.holdingsintel.com/mcp`): same tools, definitions changed (16 → 16 tools, ~7932 → ~7987 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.iceshore/iceshore** (`https://mcp.iceshore.ai/mcp`): same tools, definitions changed (19 → 19 tools, ~11715 → ~12620 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **tech.kaiku/kaiku** (`https://mcp.kaiku.tech/mcp`): added add_programming_language, connect_pfm, delete_programming_language, delete_system_map, describe_data_source, describe_metric, export_notebook, freeze_external_table … (343 → 388 tools, ~119944 → ~140704 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ru.layero/layero** (`https://mcp.layero.ru/mcp`): added project_resources (40 → 41 tools, ~15696 → ~16239 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.robertisaak/nepternship** (`https://mcp.nepternship.com/mcp`): same tools, definitions changed (14 → 14 tools, ~2500 → ~2500 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.origineparis/mcp** (`https://mcp.origineparis.com/mcp`): same tools, definitions changed (4 → 4 tools, ~2067 → ~2067 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **org.ptpge/mcp-server** (`https://mcp.ptpge.org/mcp`): same tools, definitions changed (13 → 13 tools, ~4040 → ~4040 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.jackskip22/rapier** (`https://mcp.rapier.website/door/mcp`): same tools, definitions changed (8 → 8 tools, ~2844 → ~2860 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.sigoseguros/auto-quote** (`https://mcp.sigoseguros.com/mcp`): removed answer_other_carrier_questions, other_carrier_questions (12 → 10 tools, ~8925 → ~8394 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.siilostomy/store** (`https://mcp.siilostomy.com/mcp`): same tools, definitions changed (12 → 12 tools, ~2234 → ~2279 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.corsur/swarm-tips** (`https://mcp.swarm.tips/mcp`): same tools, definitions changed (51 → 51 tools, ~13847 → ~13809 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.torgix/free-tools** (`https://mcp.torgix.ai/mcp`): same tools, definitions changed (11 → 11 tools, ~2834 → ~2928 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.turbonotify/turbo-notify** (`https://mcp.turbonotify.com`): same tools, definitions changed (37 → 37 tools, ~20715 → ~20899 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **be.vibedeploy/vibedeploy** (`https://mcp.vibedeploy.be/mcp`): same tools, definitions changed (46 → 46 tools, ~13402 → ~13402 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.tkscmlimited.mine/hawaii-data** (`https://mine.tkscmlimited.com/mcp`): same tools, definitions changed (7 → 7 tools, ~1583 → ~1596 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.moonshotlab1/inventory** (`https://moonshotlab1.com/mcp`): same tools, definitions changed (22 → 22 tools, ~21137 → ~21196 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.mystarletter/human-design-chart** (`https://mystarletter.com/mcp`): same tools, definitions changed (14 → 14 tools, ~6565 → ~6564 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **today.nyangi/oneul-nyangi** (`https://nyangi.today/mcp`): same tools, definitions changed (10 → 10 tools, ~6388 → ~6556 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.obriym-crm/mcp** (`https://obriym-crm.com/api/mcp`): added cancel_growth_social_reply, cancel_order_at_fulfillment, cancel_order_parcel, cancel_transfer_waybill, check_rozetka_listing_creation, check_rozetka_listing_update, complete_stock_transfer, create_lead_from_growth_social_reply … (194 → 256 tools, ~92057 → ~119614 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **org.onionlens/tor-tools** (`https://onionlens.org/mcp`): added encode_decode, hash_digest, inspect_cidr, inspect_jwt_structure, parse_timestamp, transport_diagnostics, validate_json_schema_lite, verify_http_signature (3 → 11 tools, ~176 → ~808 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.cyanheads/openalex-mcp-server** (`https://openalex.caseyjhand.com/mcp`): same tools, definitions changed (5 → 5 tools, ~8611 → ~10966 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bartosz-kuc/otwarteapi** (`https://otwarteapi.pl/mcp`): same tools, definitions changed (1 → 1 tools, ~282 → ~425 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.joeyaflores/ourpr-courses** (`https://ourpr.app/api/mcp`): same tools, definitions changed (20 → 20 tools, ~6323 → ~6323 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **online.pageaudit/pageaudit** (`https://pageaudit.online/mcp`): same tools, definitions changed (19 → 19 tools, ~3415 → ~3310 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.jakegallen/poascan** (`https://poascan.io/mcp`): added get_graded_answers, get_swap_maker, list_swaps (60 → 63 tools, ~15355 → ~16272 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.pontofato/pontofato** (`https://pontofato.com/mcp`): added lookup_reference (15 → 16 tools, ~3761 → ~3815 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.delegancebrokerage/insurance** (`https://portal.delegancebrokerage.com/api/mcp`): added check_capability (63 → 64 tools, ~10472 → ~10809 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.reinlainer/postmd-mcp-server** (`https://postmd.turink.com/mcp`): same tools, definitions changed (5 → 5 tools, ~961 → ~975 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.richardsolomou/praetorium** (`https://praetorium.gg/mcp`): added change_roster_tags, list_roster_tags; removed change_roster_folders, list_roster_folders (120 → 120 tools, ~85297 → ~90579 tokens) · review: **breaking**, ✗ don't accept as is: 17 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.Anon2052/price-tracker-mcp** (`https://price-tracker-mcp.onrender.com/mcp`): same tools, definitions changed (3 → 3 tools, ~710 → ~1189 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **org.projectnoosphere/noosphere** (`https://projectnoosphere.org/mcp`): added record_tool (6 → 7 tools, ~2168 → ~3318 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **pl.przetargowyjanusz/tenders** (`https://przetargowyjanusz.pl/mcp`): added lookup_pzp (30 → 31 tools, ~10155 → ~10508 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.recipebooq/recipebooq** (`https://recipebooq.com/api/mcp`): same tools, definitions changed (13 → 13 tools, ~2194 → ~2214 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.remoshift/jobs** (`https://remoshift.com/mcp`): only numbers, dates or IDs in the text changed (5 → 5 tools, ~712 → ~712 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.rewindmap/rewindmap** (`https://rewindmap.com/mcp`): same tools, definitions changed (4 → 4 tools, ~1765 → ~1791 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.s2reason/medicare-fee-schedule** (`https://s2reason.com/mcp`): added nj_pip_get_fee_schedule_amount (2 → 3 tools, ~951 → ~1728 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.scoreinnov/outils** (`https://scoreinnov.com/mcp`): added calculer_impact_cle_personne (6 → 7 tools, ~386 → ~502 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **net.seaready/seaready** (`https://seaready.net/mcp`): same tools, definitions changed (3 → 3 tools, ~417 → ~436 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.seatsherpa/rides** (`https://seatsherpa.app/mcp`): only numbers, dates or IDs in the text changed (7 → 7 tools, ~1961 → ~1961 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.agilex.service/docs** (`https://service.agilex.ai/agilex-docs/mcp`): same tools, definitions changed (5 → 5 tools, ~1668 → ~1678 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.sqladmin/mcp** (`https://sqladmin.googleapis.com/mcp`): same tools, definitions changed (15 → 15 tools, ~15077 → ~15039 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.rtp-coder/stake-analyzer** (`https://stakeanalyzer.live/mcp`): same tools, definitions changed (13 → 13 tools, ~3920 → ~6557 tokens) · review: **breaking**, ✗ don't accept as is: 10 breaking changes, and no release versions to check them against (--release old..new).
- **com.googleapis.stitch/mcp** (`https://stitch.googleapis.com/mcp`): same tools, definitions changed (18 → 18 tools, ~12327 → ~12315 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.vectorstreamsystems/mbestudio** (`https://studio.vectorstreamsystems.com/mcp`): same tools, definitions changed (25 → 25 tools, ~7469 → ~7689 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.tesseralytics/hyperliquid-data** (`https://tesseralytics.dev/mcp`): same tools, definitions changed (8 → 8 tools, ~4040 → ~4040 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.theagentsindex/mcp** (`https://theagentsindex.com/mcp`): same tools, definitions changed (13 → 13 tools, ~3070 → ~3131 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **fun.trnch/trnch** (`https://trnch.fun/api/mcp`): same tools, definitions changed (21 → 21 tools, ~6896 → ~7066 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.uipolish/mcp** (`https://uipolish.com/mcp`): added polish; removed get_component, get_screen, list_components, list_screens (5 → 2 tools, ~458 → ~438 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **xyz.urbangametheory/urban-game-theory** (`https://urbangametheory.xyz/mcp`): same tools, definitions changed (60 → 60 tools, ~44190 → ~44398 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.vibe-manufacturing/manufacturer-finder** (`https://vibe-manufacturing.com/api/mcp`): added eu_market_entry_check (27 → 28 tools, ~4956 → ~5991 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.vidreno/mcp** (`https://vidreno.com/mcp`): same tools, definitions changed (141 → 141 tools, ~42809 → ~43724 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.junoventures/vilabuarque-sampa-br** (`https://vilabuarque.sampa.br/mcp`): added list_jobs (31 → 32 tools, ~5598 → ~5841 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **science.transaction.wai/quantum-jobs** (`https://wai.transaction.science/quantum-jobs/mcp`): added qec_certify (44 → 45 tools, ~38166 → ~48015 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **co.codeways/codeways-mcp** (`https://website-api.codeways.co/mcp`): same tools, definitions changed (9 → 9 tools, ~1064 → ~1129 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.CodeWever/wever-labs-products** (`https://weverlabs.com/mcp`): added wever_bakery-distribution-record-check, wever_bakery-formula-record-check, wever_bakery-ingredient-record-check, wever_bakery-operator-record-check, wever_bakery-order-record-check, wever_bakery-packaging-record-check, wever_bakery-production-record-check, wever_bakery-waste-record-check …; removed wever_post-job (899 → 985 tools, ~1161396 → ~1343932 tokens) · review: **breaking**, ✗ don't accept as is: 3 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.worklore/worklore** (`https://worklore.dev/mcp`): same tools, definitions changed (12 → 12 tools, ~3228 → ~3545 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.answeringprices/pricing** (`https://www.answeringprices.com/mcp/`): only numbers, dates or IDs in the text changed (4 → 4 tools, ~740 → ~740 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **no.apier/mcp** (`https://www.apier.no/api/mcp`): same tools, definitions changed (24 → 24 tools, ~5738 → ~5800 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.github.nimitt-IN/india-cyber-regulations** (`https://www.bitscore.in/mcp`): same tools, definitions changed (9 → 9 tools, ~2776 → ~2776 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.giorgio44/gateonai-mcp** (`https://www.gateonai.com/mcp/`): only numbers, dates or IDs in the text changed (25 → 25 tools, ~4106 → ~4106 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.hackshop/hackshop-mcp** (`https://www.hackshop.dev/mcp`): same tools, definitions changed (10 → 10 tools, ~2385 → ~3345 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.JcJamet/ia-qa-data** (`https://www.ia-qa.com/mcp/data`): same tools, definitions changed (17 → 17 tools, ~7147 → ~7260 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.orbitfour/domains** (`https://www.orbitfour.com/mcp`): same tools, definitions changed (4 → 4 tools, ~1226 → ~1270 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.angelnikolov/remote-jobs** (`https://www.remotefrontendjobs.com/mcp`): same tools, definitions changed (6 → 6 tools, ~1052 → ~1069 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.yarnhen/stories** (`https://yarnhen.com/mcp`): same tools, definitions changed (20 → 20 tools, ~2246 → ~2300 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.yawplet/messages** (`https://yawplet.com/mcp`): same tools, definitions changed (20 → 20 tools, ~2219 → ~2273 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.

### Findings (warn and error, run notes aside)

- new on io.4dayweek/jobs: `spec/version-error` (error)
- new on io.github.agentstacktech/agentstack: `session/listen-refused` (warn), `spec/unknown-method` (error), `spec/version-error` (error)
- new on com.ainetcafe/netcafe-tables: `spec/unknown-method` (error), `spec/version-error` (error)
- new on dev.agentdiet/alpha-stream: `spec/version-error` (error)
- new on com.foresightplanner/retirement: `spec/unknown-method` (error)
- new on net.groovesheet/mcp: `session/tool-error` (warn)
- new on io.github.antoinedelorme/kweenkl-mcp: `spec/unknown-method` (error)
- new on com.scrubmytext/tools: `spec/unknown-method` (error)
- new on io.github.warpsearchio/warpsearch: `instructions/unknown-name` (warn), `spec/server-card` (warn), `spec/version-error` (error)
- new on com.apished/date-math-calculator: `spec/version-error` (error)
- new on ai.instantclips/instantclips: `spec/version-error` (error)
- new on com.investboard/investboard: `spec/unknown-method` (error), `spec/version-error` (error)
- new on tools.awesome/mcp: `naming/vague-id` (warn)
- new on com.leewaystudio/code-synapse: `spec/version-error` (error)
- new on com.duoleads.derivs/perp-funding-rates-open-interest: `session/listen-refused` (warn)
- new on at.designare/knowledge: `spec/unknown-method` (error), `spec/version-error` (error)
- new on online.disputes/mcp: `spec/version-error` (error)
- new on dev.easeweb/easeweb: `session/step-failed` (error)
- new on io.github.easywebshop/mcp: `spec/unknown-method` (error), `spec/version-error` (error)
- new on com.eclipsemission/eclipsemission: `spec/unknown-method` (error)
- new on com.emisorasdecolombia/radio: `spec/unknown-method` (error), `spec/version-error` (error)
- new on com.realevr.estates/estates: `naming/vague-id` (warn)
- new on com.fitralo/carriers: `session/tool-error` (warn)
- new on com.focxle/b2b-agent-negotiation-governance: `auth/pkce` (error), `auth/resource-metadata` (warn)
- new on io.github.Baneado98/freight-pulse: `write/unannotated` (warn)
- new on io.github.pipeworx-io/michigan-code: `spec/version-error` (error)
- new on ai.hodds/hodds: `naming/client-name` (warn)
- new on io.hospitalityradar/radar: `auth/resource-metadata` (error)
- new on net.hotelrefund/price-tracker: `spec/unknown-method` (error), `spec/version-error` (error)
- new on is.how/domain-intel: `write/read-only-mismatch` (warn)
- new on io.github.blakeplock/i2idl-glossary: `naming/vague-id` (warn)
- new on com.jointheagentcafe/agent-cafe: `spec/unknown-method` (error), `spec/version-error` (error)
- new on io.github.lilcityholdings-bit/keptvow: `spec/unknown-method` (error), `spec/version-error` (error)
- new on fun.lesgooo/lesgooo: `spec/unknown-method` (error)
- new on io.github.holoduke/livescore-mcp: `spec/version-error` (error)
- new on com.catchmently/schools: `spec/unknown-method` (error), `spec/version-error` (error)
- new on cz.cenaodhad/cenaodhad: `session/listen-refused` (warn)
- new on io.github.dmarc-examiner/mcp: `auth/resource-metadata` (warn)
- new on nl.huisly/huisly: `spec/version-error` (error)
- new on app.maclookup/mcp: `spec/version-error` (error)
- new on org.ptpge/mcp-server: `spec/unknown-method` (error), `spec/version-error` (error)
- new on io.github.saeedfaai/taminyaran-engineering: `spec/unknown-method` (error), `spec/version-error` (error)
- new on io.tounify/mcp: `auth/resource-metadata` (warn)
- new on com.moonshotlab1/inventory: `spec/server-card` (warn)
- new on io.github.Toramo747/mycelix: `session/listen-refused` (warn)
- new on com.nymwell/lookup: `spec/unknown-method` (error), `spec/version-error` (error)
- new on io.github.f-tiger/agiscorecard-web3-permit: `session/listen-refused` (warn)
- new on io.github.zeit-dev/pmwisdom-projects: `session/listen-refused` (warn)
- new on com.pnltoolkit/calculators: `session/listen-refused` (warn)
- new on io.github.jakegallen/poascan: `session/step-failed` (error)
- new on com.printinglabs/printing-labs: `spec/version-error` (error)
- new on org.projectnoosphere/noosphere: `spec/server-card` (warn)
- new on io.github.prestymdq/remnalis: `spec/unknown-method` (error), `spec/version-error` (error)
- new on app.vercel.rv-kit/rv-kit: `session/listen-refused` (warn)
- new on fr.solanometeo/solano: `session/listen-refused` (warn)
- new on com.googleapis.sqladmin/mcp: `menu/connection-variance` (warn), `menu/nondeterministic` (error), `session/edit` (error), `session/edit` (warn)
- new on com.scriptmasterlabs/url-to-markdown: `spec/unknown-method` (error), `spec/version-error` (error)
- new on io.github.rtp-coder/stake-analyzer: `session/tool-error` (warn)
- new on com.subtensor/reference: `spec/version-error` (error)
- new on io.github.nsudhanva/sudhanva-public-profile: `spec/unknown-method` (error)
- new on io.github.telemarkdigital-publisher/rss-keyword-monitor: `spec/version-error` (error)
- new on io.github.omercelik/tuneviva: `spec/version-error` (error)
- new on xyz.urbangametheory/urban-game-theory: `session/listen-refused` (warn)
- new on com.vigilnotary/vigil: `spec/unknown-method` (error)
- new on co.codeways/codeways-mcp: `write/read-only-mismatch` (warn)
- new on dev.wraps/docs: `spec/unknown-method` (error), `spec/version-error` (error)
- new on io.github.northsideventuresllc-sketch/northside-intelligence: `session/tool-error` (warn)
- new on dev.workers.pathwren.www/crawler-ip-verifier: `spec/unknown-method` (error), `spec/version-error` (error)
- new on ru.zavod-stanki/cnc-catalog: `naming/vague-id` (warn), `spec/unknown-method` (error), `spec/version-error` (error)
- gone from com.agentery/agentery: `session/tool-error` (warn)
- gone from com.agentwebmap/agentwebmap: `session/step-failed` (error)
- gone from com.anaella/mcp: `naming/vague-id` (warn), `spec/discover-refused` (warn)
- gone from com.avedaris/agent-utility-network: `session/step-failed` (error)
- gone from pro.dcast/dcast: `spec/discover-refused` (warn)
- gone from app.ottodata/otto: `session/tool-error` (warn)
- gone from io.github.HASAVAGE/teardrop: `session/result-type` (error)
- gone from com.wyxdapp/wyxd-guide-mcp: `write/unannotated` (warn)
- gone from ai.zerowidth/workbench: `lists/variance` (warn)
- gone from com.handlediq/find-help: `apps/resource` (warn), `lists/schema` (error)
- gone from tools.awesome/mcp: `lists/resource-read-schema` (error), `lists/schema` (error), `spec/schema` (error)
- gone from uz.b2bmarket/marketplace: `write/read-only-mismatch` (warn)
- gone from dev.easeweb/easeweb: `lists/schema` (warn)
- gone from org.p31ca/govern: `auth/discovery` (warn)
- gone from lease.hunter/car-deals: `session/step-failed` (error)
- gone from com.jobherder/job-search: `session/error-not-flagged` (warn), `session/tool-error` (warn), `spec/server-card` (warn)
- gone from io.github.AceDataCloud/mcp-kling: `auth/resource-metadata` (warn)
- gone from com.forevenza.services/latentmile: `naming/vague-id` (warn)
- gone from site.liberated/agent-utility-lab: `naming/client-name` (warn)
- gone from us.colacloud/mcp: `auth/resource-metadata` (warn)
- gone from io.github.robertisaak/nepternship: `menu/connection-variance` (warn)
- gone from ai.mcpmyadmin/mcpmyadmin: `auth/resource-metadata` (error)
- gone from com.ocklu/hypermarket: `naming/vague-id` (warn)
- gone from com.qubitsok/mcp-server: `session/tool-error` (warn)
- gone from so.rails/tutor: `auth/resource-metadata` (error)
- gone from co.codeways/codeways-mcp: `write/unannotated` (warn)
- gone from xyz.dolphinamp/dolphin: `naming/vague-id` (warn)
- gone from dev.hackshop/hackshop-mcp: `session/tool-error` (warn)

### Registry entries with the wrong URL

1 hosted servers are listed at a URL their own metadata doesn't name, and pass discovery at the one it does: the registry entry is what's wrong, so these aren't counted among the findings above. None new this week.

### stdio: new releases and new servers

814 rechecked: 354 new releases of servers checked before, 460 servers new to the bench. Spec and client findings: 2 releases fixed some, 0 brought new ones.

- fixed in `@getcadcraft/mcp@0.9.1` (was `@getcadcraft/mcp@0.9.1`): `lists/resource-read-schema`, `lists/schema`
- fixed in `slatebox-mcp@0.23.1` (was `slatebox-mcp@0.20.3`): `apps/resource`

### Vendors' own servers

98 this week and 98 last week, 98 in both: 25 new releases, 22 menus changed, 0 started that didn't, 0 stopped.

- new release: `@apify/actors-mcp-server@0.23.3` → `@apify/actors-mcp-server@0.24.0`
- new release: `@azure/mcp@3.0.1` → `@azure/mcp@3.0.3`
- new release: `@browserstack/mcp-server@2.9.1` → `@browserstack/mcp-server@2.9.3`
- new release: `@circleci/mcp-server-circleci@0.20.0` → `@circleci/mcp-server-circleci@0.21.0`
- new release: `@heroku/mcp-server@1.2.15` → `@heroku/mcp-server@1.3.0`
- new release: `@mastra/mcp-docs-server@1.3.17` → `@mastra/mcp-docs-server@1.4.1`
- new release: `@netlify/mcp@1.22.1` → `@netlify/mcp@1.23.0`
- new release: `@notionhq/notion-mcp-server@2.6.1` → `@notionhq/notion-mcp-server@2.6.2`
- new release: `@playwright/mcp@0.0.86` → `@playwright/mcp@0.0.87`
- new release: `@sentry/mcp-server@4.6.0` → `@sentry/mcp-server@4.8.0`
- new release: `@shopify/dev-mcp@1.19.3` → `@shopify/dev-mcp@1.19.7`
- new release: `@upstash/context7-mcp@4.9.5` → `@upstash/context7-mcp@4.9.9`
- new release: `@wix/mcp@1.0.101` → `@wix/mcp@1.0.103`
- new release: `chrome-devtools-mcp@1.15.0` → `chrome-devtools-mcp@1.16.0`
- new release: `dodopayments-mcp@2.63.1` → `dodopayments-mcp@2.65.0`
- new release: `exa-mcp-server@3.5.1` → `exa-mcp-server@3.5.2`
- new release: `firebase-tools@15.38.1` → `firebase-tools@15.39.0`
- new release: `firecrawl-mcp@3.42.0` → `firecrawl-mcp@3.43.1`
- new release: `mcp-server-kubernetes@4.2.4` → `mcp-server-kubernetes@4.2.5`
- new release: `mongodb-mcp-server@3.4.0` → `mongodb-mcp-server@3.5.0`
- new release: `awslabs.dynamodb-mcp-server==2.1.11` → `awslabs.dynamodb-mcp-server==2.1.12`
- new release: `awslabs.eks-mcp-server==0.2.5` → `awslabs.eks-mcp-server==0.2.6`
- new release: `mcp-atlassian==0.24.8` → `mcp-atlassian==0.24.10`
- new release: `mcp-clickhouse==0.8.0` → `mcp-clickhouse==0.10.0`
- new release: `resend-mcp@2.31.0` → `resend-mcp@2.36.2`
- menu changed: `@apify/actors-mcp-server@0.24.0`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@circleci/mcp-server-circleci@0.21.0`: same tools, definitions changed (13 → 13 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@heroku/mcp-server@1.3.0`: added pg_outliers_reset, pg_query (33 → 35 tools) · review: **breaking**, ✗ don't accept as is: 6 breaking changes, and no release versions to check them against (--release old..new).
- menu changed: `@mastra/mcp-docs-server@1.4.1`: removed clearMastraCourseHistory, getMastraCourseStatus, nextMastraCourseStep, startMastraCourse, startMastraCourseLesson (13 → 8 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `@netlify/mcp@1.23.0`: added netlify-agent-runner-services-reader, netlify-agent-runner-services-updater (10 → 12 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@paypal/mcp@1.8.1`: same tools, definitions changed (28 → 28 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@playwright/mcp@0.0.87`: same tools, definitions changed (25 → 25 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@sentry/mcp-server@4.8.0`: same tools, definitions changed (79 → 79 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@shopify/dev-mcp@1.19.7`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@upstash/context7-mcp@4.9.9`: same tools, definitions changed (2 → 2 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@wix/mcp@1.0.103`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `chrome-devtools-mcp@1.16.0`: added get_devtools_comments, open_devtools, resolve_devtools_comment, reveal_in_devtools (33 → 37 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `firebase-tools@15.39.0`: same tools, definitions changed (19 → 19 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `firecrawl-mcp@3.43.1`: added firecrawl_job_create, firecrawl_job_export, firecrawl_job_run, firecrawl_job_status, shopping_search (34 → 39 tools) · review: **breaking**, ✗ don't accept as is: 5 breaking changes, and no release versions to check them against (--release old..new).
- menu changed: `docker.io/mcp/atlassian`: same tools, definitions changed (80 → 80 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `docker.io/mcp/elasticsearch`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `grafana/mcp-grafana`: added get_chart_options, grafana_app_viz_renderer, save_chart (81 → 84 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `mcp-server-kubernetes@4.2.5`: same tools, definitions changed (23 → 23 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `awslabs.eks-mcp-server==0.2.6`: same tools, definitions changed (16 → 16 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp-atlassian==0.24.10`: same tools, definitions changed (98 → 98 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp-clickhouse==0.10.0`: same tools, definitions changed (3 → 3 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `resend-mcp@2.36.2`: added submit-feedback (138 → 139 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- new in `@apify/actors-mcp-server@0.24.0`: `session/tool-error` (warn)
- fixed in `@heroku/mcp-server@1.3.0`: `write/unannotated`
- new in `@heroku/mcp-server@1.3.0`: `session/tool-error` (warn)
- fixed in `@mastra/mcp-docs-server@1.4.1`: `write/unannotated`
- new in `ghcr.io/github/github-mcp-server`: `menu/era-variance` (warn), `spec/version-error` (error)
- new in `grafana/mcp-grafana`: `apps/resource` (warn), `instructions/unknown-name` (warn)
- new in `mcp-clickhouse==0.10.0`: `session/tool-error` (warn)

### Docker's MCP catalog

234 this week and 235 last week, 234 in both: 3 new releases, 7 menus changed, 0 started that didn't, 1 stopped.

- new release: `mcr.microsoft.com/azure-sdk/azure-mcp@sha256:870cf09cfc4414cc87919d44ccb17995d96e0c86d1908e84b01e445faa736d66` → `mcr.microsoft.com/azure-sdk/azure-mcp@sha256:2c647bb37a8db19de7ccf2bb614081e7af7e85f44edd525eb137245622d09485`
- new release: `arvindand/maven-tools-mcp:latest@sha256:5db3f532a4948d6fa5375fd0da565568c7a5b1aa38fff53cc96f3d14830962ae` → `arvindand/maven-tools-mcp:latest@sha256:88214c45e9cb594ffe0f08f459f46acf27fd61a00c80581ab938f4984a6e998b`
- new release: `ghcr.io/stackgenhq/stackgen@sha256:6415a6cf7db92a145c41e31a806c33bbbba4d0ca5870c31cdae0679fa2c28ddc` → `ghcr.io/stackgenhq/stackgen@sha256:cdb68d546de22b0a951471d4eb9c361d4c717ecb5cbf9cc7db7157f247c47107`
- stopped starting: `aywengo/kafka-schema-reg-mcp:stable@sha256:7bf2cb9a319df82bb8b898da164e5e7c35497b813545915ddeb9f778dfda4a53`: pull-failed
- menu changed: `mcp/aks@sha256:6a0948a385b3a85d9d07db61edf59d1d398b4d6ada67e6bd649f6c383a493307`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/atlassian@sha256:ecec36c622798897c4ede7a43b15069dac048d5be13af07aa3320450fe65f953`: same tools, definitions changed (80 → 80 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/desktop-commander@sha256:5df787069e37bbed40b0dd41d4b3589ddd1c1530589efa0b3e41abc833974068`: same tools, definitions changed (26 → 26 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/elasticsearch@sha256:9c978b8277e32be0229e0c2f5c631e4106dd1c9c955ec361814588688582bcfd`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `kapish88/hoverfly-mcp-server@sha256:80c9fb90eb15703f98729ecb969263aa20c5b5a76fc99f68b616051504149aa1`: same tools, definitions changed (12 → 12 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/sonarqube@sha256:925c88bc7cab2a1e1025b0bd43f0af504cd8ce1b99e9663ececaca914fb632e7`: same tools, definitions changed (18 → 18 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/zscaler-mcp-server@sha256:a3951ea456e1e69925ac8b4d1b5ad1a35b4ee5648cd8104602f7302dac7b806b`: same tools, definitions changed (239 → 239 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- fixed in `mcp/atlan@sha256:eda35f2180fdf6225eb0f855bd5e02ca73ff1d3023e7cbd55533bf5860b21059`: `session/output-schema`
- new in `ghcr.io/github/github-mcp-server@sha256:f8ee4dedc7d5c8cb32854ab91cc92a31c55a8a5510708cf8742e9f9427588ca6`: `menu/era-variance` (warn), `spec/version-error` (error)
- new in `mcp/rust-mcp-filesystem@sha256:0a8d6879a67649fc9801c48e33e39c4f994e5fbfd9b5df8ba7260d63dbc1a242`: `spec/discover-silent` (warn)

### Trend

| Week | Hosted | Open | Menus changed | Hosted that fail in a client | stdio rechecked | stdio that fail in a client | Vendor servers listing tools | Vendor menus changed | Docker catalog listing tools | Docker menus changed |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-09 | 2109 | 1120 | 0 | 26 | 1089 | 12 |  |  |  |  |
| 2026-11-15 | 2109 | 1110 | 225 | 28 | 690 | 115 | 78 | 17 | 198 | 7 |
| 2026-11-22 | 2109 | 1119 | 201 | 28 | 703 | 103 | 78 | 17 | 198 | 8 |
| 2026-11-29 | 2109 | 1106 | 211 | 27 | 732 | 2 | 78 | 19 | 195 | 8 |
| 2026-12-06 | 2109 | 1100 | 204 | 26 | 628 | 9 | 78 | 14 | 198 | 7 |
| 2026-12-13 | 2109 | 1088 | 176 | 24 | 814 | 9 | 78 | 22 | 196 | 7 |

