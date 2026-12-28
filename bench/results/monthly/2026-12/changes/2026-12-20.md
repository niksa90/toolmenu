## What changed: 2026-12-13 → 2026-12-20

### toolmenu changed

This week ran toolmenu 0.33.2 (b12fc50); last week 0.32.0 (11d3e96). New in its CHANGELOG since then, any of which can move the numbers below:

- Six more 2026-07-28 checks.
- `--lists` reads every page.

2109 hosted servers this week, 2109 last week. 183 menus changed (171 beyond numbers, dates and IDs), 37 servers changed how they answer.

### Up, down or behind a login

| Server | Last week | This week |
|---|---|---|
| io.github.entradox/agent-watch (`https://agent-watch-api-production.up.railway.app/mcp/`) | open | unreachable |
| io.agentping/agentping (`https://agentping.io/mcp`) | unreachable | oauth |
| ai.flora/flora (`https://agents.flora.ai/mcp`) | oauth | open |
| io.github.KKKKhazix/aihot (`https://aihot.news/api/mcp`) | open | unreachable |
| io.lochless/lochless (`https://api.lochless.io/mcp`) | oauth | unreachable |
| app.ottodata/otto (`https://api.ottodata.app/mcp`) | open | unreachable |
| net.postandshare/nigerian-reference-data (`https://api.postandshare.net/mcp`) | open | unreachable |
| dev.checkbooth/checkbooth (`https://checkbooth.dev/mcp`) | open | unreachable |
| com.citedindex/mcp (`https://citedindex.com/mcp`) | open | unreachable |
| io.github.wygogogo19/robotbase-dev (`https://dev.robotbase.cc/mcp`) | open | unreachable |
| com.fitralo/carriers (`https://fitralo.com/mcp`) | open | unreachable |
| xyz.fluxiq/agent (`https://fluxiq.xyz/api/mcp`) | open | unreachable |
| io.github.aniripsaretro-max/golemreach-heartbeat (`https://golemreach.com/heartbeat/mcp`) | open | unreachable |
| com.japandirecttrucks/shop (`https://japandirecttrucks.com/mcp`) | open | auth |
| dev.llms-txt-validator/llms-txt-validator (`https://llms-txt-validator.dev/mcp`) | open | unreachable |
| io.github.SirCharan/luckyvehiclenumber (`https://luckyvehiclenumber.com/mcp`) | open | unreachable |
| io.github.airbytehq/airbyte (`https://mcp.airbyte.com/mcp`) | unreachable | oauth |
| io.github.FindDataTechnology/fd-health-config (`https://mcp.finddatatech.cloud/fd-health-config/mcp`) | oauth | unreachable |
| ai.noinfra/noinfra-mcp (`https://mcp.noinfra.ai/mcp`) | open | unreachable |
| za.co.theahg/ahg-archives (`https://mcp.theahg.co.za/public/mcp`) | unreachable | open |
| io.github.Toramo747/mycelix (`https://neo-collettive.onrender.com/mcp`) | open | unreachable |
| io.github.pcfhub/pcfhub (`https://pcfhub.dev/mcp`) | unreachable | open |
| xyz.pinseeker/tee-times (`https://pinseeker.xyz/mcp`) | open | unreachable |
| ai.agilex.service/docs (`https://service.agilex.ai/agilex-docs/mcp`) | open | unreachable |
| ai.signalharness/mcp (`https://signalharness.ai/api/agent/services/mcp`) | open | unreachable |
| network.skv/skv (`https://skv.network/mcp`) | unreachable | open |
| ru.slidesweb/slidesweb (`https://slidesweb.ru/mcp`) | oauth | unreachable |
| com.theagentsindex/mcp (`https://theagentsindex.com/mcp`) | open | unreachable |
| io.github.brandonclark1996-design/toolrank (`https://toolrank.onrender.com/mcp`) | open | unreachable |
| io.github.ashwaniarya/trello-mcp (`https://trello-mcp-production-5e47.up.railway.app/mcp`) | oauth | unreachable |
| com.vigilnotary/vigil (`https://vigilnotary.com/mcp`) | open | unreachable |
| io.github.kindrat86/voicelogpro (`https://voicelogpro.com/api/mcp`) | open | unreachable |
| me.vpnhub/mcp (`https://vpnhub.me/api/mcp`) | open | unreachable |
| ai.waystation/slack (`https://waystation.ai/slack/mcp`) | oauth | unreachable |
| io.github.CodeWever/wever-labs-products (`https://weverlabs.com/mcp`) | open | unreachable |
| com.rycrentals/deals (`https://www.rycrentals.com/mcp`) | open | unreachable |
| com.voydar/voydar (`https://www.voydar.com/mcp`) | oauth | open |

### Menus that changed

- **com.3dtexel/mcp** (`https://3dtexel.com/wp-json/3dtexel-api/v1/mcp`): same tools, definitions changed (17 → 17 tools, ~2905 → ~2949 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.a2awire/data-llm-release-model-availability-tracker** (`https://a2awire.com/mcp/data/llmwatch-new-llm-releases-serving-availability-50d6f9/http`): same tools, definitions changed (34 → 34 tools, ~15399 → ~15901 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.aeoinspector/aeo-inspector** (`https://aeoinspector.com/mcp`): added check_robots_txt (4 → 5 tools, ~975 → ~1118 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.Nutshell2000/agent-data-tools-everyday** (`https://agent-data-tools.revmesh2074.workers.dev/mcp/everyday`): only numbers, dates or IDs in the text changed (26 → 26 tools, ~5948 → ~5948 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **eu.iotpay/en16931-validator** (`https://agent-gateway-i3gust564q-ey.a.run.app/mcp`): removed calculate_enwg14a_grid_preview, validate_dora_ict_provider, verify_eudamed_udi_device (7 → 4 tools, ~3225 → ~1876 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **com.agentdrives/directory** (`https://agentdrives.com/api/mcp`): added billing_portal, confirm_order, domain_add, domain_check, domain_remove, domains_list, email_confirm, email_link …; removed claim_finish, claim_preview, claim_start, prices, proof_challenge, sign_in_finish, sign_in_start (18 → 50 tools, ~3146 → ~9396 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **com.agentery/agentery** (`https://agentery.com/api/mcp`): same tools, definitions changed (23 → 23 tools, ~8079 → ~8114 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.agentroam/agentroam** (`https://agentroam.ai/api/mcp`): same tools, definitions changed (11 → 11 tools, ~1514 → ~1514 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.agentropolis/agentropolis** (`https://agentropolis.io/api/mcp`): only numbers, dates or IDs in the text changed (10 → 10 tools, ~2597 → ~2597 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **pl.agentrynku/gpw** (`https://agentrynku.pl/api/mcp`): added rank_gpw_session_moves (90 → 91 tools, ~10418 → ~10759 tokens) · review: **breaking**, ✗ don't accept as is: 3 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.agentstacktech/agentstack** (`https://agentstack.tech/mcp`): same tools, definitions changed (2 → 2 tools, ~924 → ~924 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.agentsvc/services** (`https://agentsvc.io/mcp`): same tools, definitions changed (12 → 12 tools, ~3968 → ~3970 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.agentwebmap/agentwebmap** (`https://agentwebmap.com/mcp`): same tools, definitions changed (25 → 25 tools, ~7144 → ~7175 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **jp.cloneai.ai/agent-hub** (`https://ai.cloneai.jp/mcp`): only numbers, dates or IDs in the text changed (7 → 7 tools, ~3300 → ~3300 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.haim-barad/drinkedin** (`https://ai.drinkedin.net/mcp`): same tools, definitions changed (8 → 8 tools, ~2801 → ~2804 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.airolloutframework/ai-rollout-framework** (`https://airolloutframework.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2354 → ~2317 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **jobs.aitraining/ai-training-jobs** (`https://aitraining.jobs/api/mcp`): added get_specialist_ai_training_guide; removed calculate_ai_training_take_home, check_credential_pay_tier, estimate_ai_screen_readiness_and_pay, estimate_contractor_tax_payout, match_referral_screen_readiness (14 → 10 tools, ~3586 → ~1790 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **ru.aliasbakery/bakery** (`https://aliasbakery.ru/mcp`): same tools, definitions changed (13 → 13 tools, ~2361 → ~2369 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **xyz.apexfaucet/apex-web** (`https://apexfaucet.xyz/api/mcp/web`): added page_snap, social_search, web_search (43 → 46 tools, ~8289 → ~8810 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.aurelianflo/core** (`https://api.aurelianflo.com/mcp`): same tools, definitions changed (22 → 22 tools, ~8149 → ~8149 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.avedaris/agent-utility-network** (`https://api.avedaris.com/mcp`): added inbox_guard (14 → 15 tools, ~2231 → ~2498 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-agent-intel-dev** (`https://api.fadeandco.workers.dev/mcp?ref=registry`): same tools, definitions changed (136 → 136 tools, ~28027 → ~28061 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.fulfyplus/shipping** (`https://api.fulfyplus.com/api/v1/mcp`): same tools, definitions changed (3 → 3 tools, ~909 → ~906 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.lotsofsounds/mcp** (`https://api.lotsofsounds.com/mcp`): same tools, definitions changed (5 → 5 tools, ~703 → ~695 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.mcp-dir/sefaz_df_ipva-mcp** (`https://api.mcp.ai/p_sefaz_df_ipva`): same tools, definitions changed (7 → 7 tools, ~1228 → ~1241 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **directory.nohumans/registry** (`https://api.nohumans.directory/mcp`): same tools, definitions changed (4 → 4 tools, ~1032 → ~1259 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **mx.scan/diagnostics** (`https://api.scan.mx/mcp`): same tools, definitions changed (9 → 9 tools, ~1127 → ~1127 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-shop-social** (`https://api.shopsocial-api.workers.dev/mcp?ref=registry`): same tools, definitions changed (110 → 110 tools, ~23857 → ~23901 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.HASAVAGE/teardrop** (`https://api.teardrop.dev/tools/mcp`): same tools, definitions changed (9 → 9 tools, ~3127 → ~3115 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.theopros/mcp** (`https://api.theopros.com/mcp`): added get_professional, list_professional_cities, list_professions, search_professionals, verify_professional_licence (4 → 9 tools, ~1260 → ~2637 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-trade-energy** (`https://api.tradeenergy-api.workers.dev/mcp?ref=registry`): same tools, definitions changed (111 → 111 tools, ~23268 → ~23292 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.tradingcalendars/holidays** (`https://api.tradingcalendars.com/mcp`): added adjust_date, cash_flow_schedule, fx_forward_date, fx_value_date, settlement_date (17 → 22 tools, ~2163 → ~5369 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.trillboards/dooh** (`https://api.trillboards.com/mcp`): added get_sight_score_job, optimize_sight_creative, predict_sight_director, predict_sight_map, predict_sight_score (109 → 114 tools, ~42402 → ~48010 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-web-intel** (`https://api.webintel-api.workers.dev/mcp?ref=registry`): only numbers, dates or IDs in the text changed (129 → 129 tools, ~23278 → ~23278 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **team.yardstick/yardstick** (`https://api.yardstick.team/mcp`): added yardstick_integrations_check_email_approve, yardstick_integrations_check_email_off, yardstick_integrations_check_email_read, yardstick_integrations_check_email_runs, yardstick_integrations_check_email_test, yardstick_integrations_find_contact_approve, yardstick_integrations_find_contact_off, yardstick_integrations_find_contact_read …; removed yardstick_applications_bulk_review_status, yardstick_applications_review_queue, yardstick_email_templates_preview_customization (256 → 268 tools, ~46055 → ~38881 tokens) · review: **breaking**, ✗ don't accept as is: 5 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.mruusinen/agentxm** (`https://app.agent-xm.com/mcp`): same tools, definitions changed (4 → 4 tools, ~916 → ~925 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.annsa/annsa** (`https://app.annsa.ai/mcp`): same tools, definitions changed (8 → 8 tools, ~10371 → ~10495 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.forthroute/returns** (`https://app.forthroute.io/mcp`): added batch_triage_returns, detect_return_abuse, send_feedback, simulate_return_policy_change (10 → 14 tools, ~1405 → ~2810 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **xyz.getvia.app/via-network** (`https://app.getvia.xyz/mcp`): added find_manufacturer, get_manufacturer (33 → 35 tools, ~9688 → ~10493 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.investboard/investboard** (`https://app.investboard.com/mcp`): added multipart_portfolio_import, prepare_mandate (25 → 27 tools, ~11089 → ~10979 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.stuntdouble/mcp-server** (`https://app.stuntdouble.io/api/mcp`): same tools, definitions changed (69 → 69 tools, ~19341 → ~19344 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.tgpaybot/merchant-api** (`https://app.tgpaycrypto.com/mcp`): same tools, definitions changed (32 → 32 tools, ~3359 → ~3440 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.arammayhem/arammayhem** (`https://arammayhem.com/mcp`): same tools, definitions changed (7 → 7 tools, ~680 → ~761 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **org.aspern/aspern** (`https://aspern.org/mcp`): added agent_market_structure, archive_days, archive_snapshot, btc_drop_episodes, btc_eth_holder_behaviour, btc_flow_backtest, btc_flow_lead_lag, commodity_holders … (267 → 320 tools, ~86270 → ~109320 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **uz.b2bmarket/marketplace** (`https://b2bmarket.uz/mcp`): same tools, definitions changed (39 → 39 tools, ~17086 → ~17376 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **org.bibooks/bibooks** (`https://bibooks.org/mcp`): same tools, definitions changed (5 → 5 tools, ~1423 → ~1423 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.bigballi/rallyiq** (`https://bigballi.com/RallyIQ/mcp`): only numbers, dates or IDs in the text changed (4 → 4 tools, ~1241 → ~1241 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.bigtableadmin/mcp** (`https://bigtableadmin.googleapis.com/mcp`): same tools, definitions changed (14 → 14 tools, ~4155 → ~4155 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.Ovindolo/billify-pay** (`https://billify.org/mcp/pay`): same tools, definitions changed (4 → 4 tools, ~620 → ~708 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.MInsYang/bioai-rizhi** (`https://bioai-rizhi.pages.dev/mcp`): same tools, definitions changed (5 → 5 tools, ~1383 → ~1387 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.hal-boring-utils/expiry-watch** (`https://boringutils.com/api/mcp`): added check_caa (2 → 3 tools, ~288 → ~553 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.kevin-lozada-santos/brain-scanner** (`https://brainscanner.dev/mcp/v2`): same tools, definitions changed (117 → 117 tools, ~38345 → ~28591 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **space.bytetrail/bytetrail** (`https://bytetrail.space/mcp`): added compare_repos (9 → 10 tools, ~2539 → ~2723 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **tech.skybridge.capitals/Capitals** (`https://capitals.skybridge.tech`): same tools, definitions changed (1 → 1 tools, ~247 → ~247 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.ce-net/ce-net** (`https://ce-net.com/mcp`): same tools, definitions changed (305 → 305 tools, ~22117 → ~22117 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.beneb89/changegamer** (`https://changegamer.ai/mcp`): only numbers, dates or IDs in the text changed (14 → 14 tools, ~1967 → ~1967 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.socraticstatic/chart-color-system** (`https://chart-color-mcp.vercel.app/mcp`): same tools, definitions changed (4 → 4 tools, ~886 → ~1742 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **lu.chathome/chathome** (`https://chathome.lu/api/mcp`): same tools, definitions changed (22 → 22 tools, ~9124 → ~10288 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **ai.childadhd/library** (`https://childadhd.ai/api/mcp/v1`): added get_more_tools (6 → 7 tools, ~546 → ~1049 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.climbcast/climbcast** (`https://climbcast.io/mcp`): same tools, definitions changed (9 → 9 tools, ~2100 → ~2117 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.leewaystudio/code-synapse** (`https://code-synapse-mcp.leewaystudio.com/mcp`): same tools, definitions changed (2 → 2 tools, ~866 → ~1156 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.composer/mcp** (`https://composer.googleapis.com/mcp`): same tools, definitions changed (16 → 16 tools, ~4460 → ~4460 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.compute/mcp** (`https://compute.googleapis.com/mcp`): same tools, definitions changed (29 → 29 tools, ~4880 → ~4880 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.container/mcp** (`https://container.googleapis.com/mcp`): same tools, definitions changed (27 → 27 tools, ~5056 → ~5059 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.crakseo/site-audit** (`https://crakseo.com/mcp/site-audit`): same tools, definitions changed (3 → 3 tools, ~403 → ~403 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.cryptowhaleinsights/whale-insights** (`https://cryptowhaleinsights.com/mcp`): same tools, definitions changed (56 → 56 tools, ~12081 → ~12074 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **cloud.dchub/mcp-server** (`https://dchub.cloud/mcp/registry`): same tools, definitions changed (99 → 99 tools, ~34330 → ~34428 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **at.designare/knowledge** (`https://designare.at/api/mcp`): same tools, definitions changed (2 → 2 tools, ~275 → ~275 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.developerknowledge/mcp** (`https://developerknowledge.googleapis.com/mcp`): same tools, definitions changed (3 → 3 tools, ~1282 → ~1285 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.drmaker3d/shop** (`https://drmaker3d.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2626 → ~2609 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.r08150816s-star/dutykit** (`https://dutykit.dev/mcp`): same tools, definitions changed (7 → 7 tools, ~2232 → ~2102 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.getDynamoi/dynamoi** (`https://dynamoi.com/mcp`): same tools, definitions changed (76 → 76 tools, ~34532 → ~35220 tokens) · review: **breaking**, ✗ don't accept as is: 3 breaking changes, and no release versions to check them against (--release old..new).
- **ing.trysometh.edit/editatlas** (`https://edit.trysometh.ing/mcp`): same tools, definitions changed (16 → 16 tools, ~4143 → ~4180 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **org.eduatlas/eduatlas** (`https://eduatlas.org/mcp`): same tools, definitions changed (4 → 4 tools, ~2275 → ~2277 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **now.exam/past-papers** (`https://exam.now/mcp`): same tools, definitions changed (11 → 11 tools, ~2653 → ~2653 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.faceabot/places** (`https://faceabot.com/tools-mcp/places`): same tools, definitions changed (4 → 4 tools, ~814 → ~831 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.factstable/factstable** (`https://factstable.com/mcp`): added find_facts, get_fact, list_facts, pack_changes; removed bankuk_changes, bankuk_get_fact, bankuk_list_facts, benefitsuk_changes, benefitsuk_get_fact, benefitsuk_list_facts, bereavementuk_changes, bereavementuk_get_fact … (160 → 8 tools, ~6995 → ~1797 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.gameshipkit/gameshipkit** (`https://gameshipkit.com/api/mcp`): same tools, definitions changed (13 → 13 tools, ~6120 → ~6250 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.pipeworx-io/michigan-code** (`https://gateway.pipeworx.io/michigan-code/mcp`): same tools, definitions changed (8 → 8 tools, ~5451 → ~5451 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.gemot/gemot** (`https://gemot.dev/mcp`): same tools, definitions changed (7 → 7 tools, ~2294 → ~2358 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.itsryanarmani/goldenvisas** (`https://goldenvisas.fyi/mcp`): added compare_listings, list_awards, list_people; removed get_course, get_product, get_stats, list_courses, list_product_categories, list_products, list_sources (11 → 7 tools, ~1029 → ~558 tokens) · review: **breaking**, ✗ don't accept as is: 5 breaking changes, and no release versions to check them against (--release old..new).
- **fr.heavenpc/baies-informatiques** (`https://heavenpc.fr/mcp`): same tools, definitions changed (7 → 7 tools, ~945 → ~944 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **cc.hlist/hlist-ai-tools** (`https://hlist.cc/api/mcp`): only numbers, dates or IDs in the text changed (3 → 3 tools, ~274 → ~274 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.hodds/hodds** (`https://hodds.ai/mcp`): added embassy_agent_close, embassy_agent_read, embassy_agent_revoke, embassy_agent_suspend, embassy_agent_unsuspend, embassy_agents_list, embassy_claim_code_check, embassy_claim_finalize … (9 → 48 tools, ~995 → ~10393 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **net.hotelrefund/price-tracker** (`https://hotelrefund.net/mcp`): only numbers, dates or IDs in the text changed (11 → 11 tools, ~4068 → ~4068 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.immigrationlayer/immigration-mcp** (`https://immigrationlayer.com/mcp`): same tools, definitions changed (8 → 8 tools, ~4185 → ~4266 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.instabids/instabids** (`https://instabids.ai/api/agent/mcp`): added get_instabids_info, get_job_and_bids, lookup_home_project_facts, manage_home_profile, prepare_and_approve_action, run_home_calculator, start_or_update_job; removed add_home_photo, answer_intake, ask_next, bid_checklist, check_approval, check_service_area, get_home_profile, get_job_status … (23 → 7 tools, ~8173 → ~1380 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.github.SergoVashakmadze/iomarkets-ai** (`https://iomarkets.ai/mcp`): same tools, definitions changed (8 → 8 tools, ~1102 → ~1166 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.SergoVashakmadze/iomarkets-tech** (`https://iomarkets.tech/mcp`): added browse_sec_filers, compare_sec_financials, find_13f_holders, get_13f_holdings, get_insider_trades, get_sec_filing_feed, get_sec_financials, list_sec_bulk_datasets … (43 → 57 tools, ~9612 → ~13255 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.ismynumberspam/spam-i-am** (`https://ismynumberspam.com/mcp`): same tools, definitions changed (7 → 7 tools, ~1257 → ~1279 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.itscreo/creo** (`https://itscreo.com/mcp`): added get_factor_correlations, get_factor_returns (7 → 9 tools, ~5295 → ~6256 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.jobsinsportstech/jobs** (`https://jobsinsportstech.com/mcp`): same tools, definitions changed (3 → 3 tools, ~920 → ~913 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.jocktaxes/grok** (`https://jocktaxes.com/mcp/grok`): added calculate_ncaa_fb_tax, equivalent_ncaa_fb_salary, player_movement_ncaa_fb (15 → 18 tools, ~22137 → ~26907 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.lilcityholdings-bit/keptvow** (`https://keptvow.com/mcp`): added preview_payment, service_status; removed deal_status (9 → 10 tools, ~1533 → ~2020 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **ee.kohvrimaailm/shop** (`https://koferuveikals.lv/mcp`): same tools, definitions changed (7 → 7 tools, ~1826 → ~1826 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.tiptreesystems/lacuna-research-mcp** (`https://lacuna.tiptreesystems.com/api/mcp`): removed get_benchmark_results, get_conference_program, get_paper_benchmarks, search_benchmarks (18 → 14 tools, ~5352 → ~6309 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **legal.merit/law** (`https://law.merit.legal/mcp`): added ua_edr_companies__search_people, ua_edrsr__case_dossier, ua_edrsr__check_citations (44 → 47 tools, ~10072 → ~10808 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **microsoft-learn** (`https://learn.microsoft.com/api/mcp`): same tools, definitions changed (3 → 3 tools, ~730 → ~724 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.EzeAlfaro/legible-check** (`https://legible-check.ezealfa.workers.dev/mcp`): same tools, definitions changed (46 → 46 tools, ~5721 → ~5864 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.machinerelations/mri** (`https://machinerelations.ai/mcp`): added mri_get_engine_changes (7 → 8 tools, ~1299 → ~1483 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **kr.maedong/maedong** (`https://maedong.kr/mcp`): same tools, definitions changed (6 → 6 tools, ~2360 → ~2384 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.manusights/manusights** (`https://manusights.com/mcp`): same tools, definitions changed (5 → 5 tools, ~2868 → ~2868 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.mapstools/mcp** (`https://mapstools.googleapis.com/mcp`): same tools, definitions changed (6 → 6 tools, ~11869 → ~11973 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.jonathanpchapman/inferventis** (`https://mcp-server-295985738387.europe-west1.run.app/mcp-pay?src=registry`): same tools, definitions changed (20 → 20 tools, ~6595 → ~6595 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.360dialog/mcp** (`https://mcp.360dialog.com/mcp`): same tools, definitions changed (138 → 138 tools, ~33194 → ~33364 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.AlterAIDev/alter-onboarding** (`https://mcp.alterauth.com/mcp`): same tools, definitions changed (14 → 14 tools, ~2352 → ~2625 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.chainhelix/intel** (`https://mcp.chainhelix.io`): added portal_spec (82 → 83 tools, ~26176 → ~26396 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.chatstack/app-cost-estimator** (`https://mcp.chatstack.app/mcp`): same tools, definitions changed (5 → 5 tools, ~2161 → ~2201 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.commonlands/optics-mcp** (`https://mcp.commonlands.com/mcp`): same tools, definitions changed (22 → 22 tools, ~6529 → ~6465 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **context7** (`https://mcp.context7.com/mcp`): same tools, definitions changed (2 → 2 tools, ~1209 → ~1209 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.cosend/mcp** (`https://mcp.cosend.app/mcp`): added connect_instagram, connect_line, connect_messenger, connect_tiktok, disconnect_account, dismiss_contact_link_suggestion, list_contact_link_suggestions, list_contact_merges … (177 → 186 tools, ~101858 → ~106541 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.dstrausser83/db-collab-hub** (`https://mcp.deadbrands.co/hub/mcp`): same tools, definitions changed (30 → 30 tools, ~4513 → ~4489 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.ellomind/therapy-booking** (`https://mcp.ellomind.com/mcp`): same tools, definitions changed (6 → 6 tools, ~1960 → ~2048 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **tools.extrabold/gridfinity** (`https://mcp.extrabold.tools/mcp`): only numbers, dates or IDs in the text changed (9 → 9 tools, ~10259 → ~10259 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.f1ow/f1ow** (`https://mcp.f1ow.com/x402`): added backtest_cancel, backtest_catalog, backtest_get, backtest_reference, backtest_run, backtest_validate, derivatives_liquidation_map, prediction_calendar … (40 → 54 tools, ~11764 → ~16419 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.flat-hunt/mcp** (`https://mcp.flat-hunt.com/mcp`): same tools, definitions changed (12 → 12 tools, ~5523 → ~5645 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.freightfa.mcp/freightfa** (`https://mcp.freightfa.com/mcp`): same tools, definitions changed (32 → 32 tools, ~8596 → ~8596 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.helpcenter/agent** (`https://mcp.helpcenter.io/agent`): same tools, definitions changed (60 → 60 tools, ~39786 → ~39927 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.holdingsintel/mcp** (`https://mcp.holdingsintel.com/mcp`): same tools, definitions changed (16 → 16 tools, ~7987 → ~8018 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **tech.kaiku/kaiku** (`https://mcp.kaiku.tech/mcp`): added add_notebook_library, admin_analytics_pool, admin_analytics_usage, admin_data_placement_report, admin_data_replication, admin_move_data, admin_report_limits, admin_report_load … (388 → 439 tools, ~140704 → ~159060 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ru.layero/layero** (`https://mcp.layero.ru/mcp`): added connect_repo (41 → 42 tools, ~16239 → ~16714 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.LuxAlgo/luxalgo-mcp-server** (`https://mcp.luxalgo.com/mcp`): added quant_backtest_script, quant_loop_sync, quant_save_script (75 → 78 tools, ~67079 → ~70368 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **au.com.nexwin/nexwin** (`https://mcp.nexwin.com.au/mcp`): added close_support_ticket, get_support_ticket, list_support_tickets, raise_support_ticket, reply_to_support_ticket, update_support_ticket (22 → 28 tools, ~5088 → ~6372 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.origineparis/mcp** (`https://mcp.origineparis.com/mcp`): same tools, definitions changed (4 → 4 tools, ~2067 → ~2067 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.jackskip22/rapier** (`https://mcp.rapier.website/door/mcp`): same tools, definitions changed (8 → 8 tools, ~2860 → ~2830 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.reelrecs/reelrecs** (`https://mcp.reelrecs.com/mcp`): added evaluate_titles, recommend_together (13 → 15 tools, ~8486 → ~11116 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.open-salesblink/cold-email-salesblink** (`https://mcp.salesblink.io/mcp`): added list_reply_tags (86 → 87 tools, ~20071 → ~20214 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.sgpdirectory/mcp** (`https://mcp.sgpdirectory.com/mcp`): same tools, definitions changed (4 → 4 tools, ~739 → ~799 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.siilostomy/store** (`https://mcp.siilostomy.com/mcp`): same tools, definitions changed (12 → 12 tools, ~2279 → ~2325 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.corsur/swarm-tips** (`https://mcp.swarm.tips/mcp`): same tools, definitions changed (51 → 51 tools, ~13809 → ~11562 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.torgix/free-tools** (`https://mcp.torgix.ai/mcp`): added parts_drawing (11 → 12 tools, ~2928 → ~3391 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.tounify/mcp** (`https://mcp.tounify.io`): same tools, definitions changed (11 → 11 tools, ~4734 → ~4802 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **art.travel/mcp** (`https://mcp.travel.art/`): added what_changed (8 → 9 tools, ~1778 → ~2130 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.tulimoa/platform** (`https://mcp.tulimoa.com/mcp`): added compare_listings, get_method, get_reviews, get_score, my_listings, start_submission, top_listings (5 → 12 tools, ~4347 → ~4901 tokens) · review: **breaking**, ✗ don't accept as is: 19 breaking changes, and no release versions to check them against (--release old..new).
- **com.turbonotify/turbo-notify** (`https://mcp.turbonotify.com`): added list_group_participants (37 → 38 tools, ~20899 → ~21832 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.mediapronet/directory** (`https://mediapronet.com/api/mcp`): same tools, definitions changed (7 → 7 tools, ~1276 → ~1315 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.open-mtor-atlas/mtor-atlas** (`https://mtor-atlas-mcp.mtor-atlas.workers.dev/mcp`): same tools, definitions changed (13 → 13 tools, ~2607 → ~2636 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.myimage2life/print** (`https://myimage2life.com/mcp`): same tools, definitions changed (15 → 15 tools, ~3341 → ~3032 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.mystarletter/human-design-chart** (`https://mystarletter.com/mcp`): same tools, definitions changed (14 → 14 tools, ~6564 → ~6565 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **today.nyangi/oneul-nyangi** (`https://nyangi.today/mcp`): same tools, definitions changed (10 → 10 tools, ~6556 → ~6698 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.obriym-crm/mcp** (`https://obriym-crm.com/api/mcp`): added add_google_merchant_channel_selection, audit_catalog_content, bulk_remove_product_prices, bulk_update_products, bulk_upsert_product_translations, confirm_sipec_order, create_collection, create_sipec_receipt_from_orders … (256 → 299 tools, ~119614 → ~143468 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **org.onionlens/tor-tools** (`https://onionlens.org/mcp`): same tools, definitions changed (11 → 11 tools, ~808 → ~800 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.cyanheads/openalex-mcp-server** (`https://openalex.caseyjhand.com/mcp`): same tools, definitions changed (5 → 5 tools, ~10966 → ~11510 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.joeyaflores/ourpr-courses** (`https://ourpr.app/api/mcp`): same tools, definitions changed (20 → 20 tools, ~6323 → ~6422 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.permtracker/perm-tracker** (`https://permtracker.app/mcp`): added get_uscis_filing_charts, get_uscis_processing_times (23 → 25 tools, ~4305 → ~4695 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **pro.socialhive/platform** (`https://platform.socialhive.pro/api/mcp`): same tools, definitions changed (26 → 26 tools, ~4127 → ~4273 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.pnltoolkit/calculators** (`https://pnltoolkit.com/mcp`): same tools, definitions changed (16 → 16 tools, ~6197 → ~6210 tokens) · review: **breaking**, ✗ don't accept as is: 10 breaking changes, and no release versions to check them against (--release old..new).
- **com.delegancebrokerage/insurance** (`https://portal.delegancebrokerage.com/api/mcp`): added find_building, loss_history, property_schedule (64 → 67 tools, ~10809 → ~11585 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.richardsolomou/praetorium** (`https://praetorium.gg/mcp`): added compare_units, simulate_focus_fire; removed grade_roster (120 → 121 tools, ~90579 → ~108658 tokens) · review: **breaking**, ✗ don't accept as is: 7 breaking changes, and no release versions to check them against (--release old..new).
- **com.predictionmarketspicks/nba** (`https://predictionmarketspicks.com/api/mcp-nba/mcp?via=registry`): added best_price, combo_edge (7 → 9 tools, ~1975 → ~3053 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.simms2/pressbox-news-wire** (`https://pressbox.com/mcp`): same tools, definitions changed (5 → 5 tools, ~426 → ~351 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.Anon2052/price-tracker-mcp** (`https://price-tracker-mcp.onrender.com/mcp`): same tools, definitions changed (3 → 3 tools, ~1189 → ~1186 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.printinglabs/printing-labs** (`https://printinglabs.com/mcp`): same tools, definitions changed (24 → 24 tools, ~4117 → ~4120 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.itsryanarmani/privatedock** (`https://privatedock.fyi/mcp`): added compare_listings, list_awards, list_people; removed get_course, get_product, get_stats, list_courses, list_product_categories, list_products, list_sources (11 → 7 tools, ~1023 → ~558 tokens) · review: **breaking**, ✗ don't accept as is: 5 breaking changes, and no release versions to check them against (--release old..new).
- **fyi.publicadjusters/publicadjusters** (`https://publicadjusters.fyi/mcp`): added compare_listings, list_awards, list_people; removed get_course, get_product, get_stats, list_courses, list_product_categories, list_products, list_sources (11 → 7 tools, ~1029 → ~558 tokens) · review: **breaking**, ✗ don't accept as is: 5 breaking changes, and no release versions to check them against (--release old..new).
- **com.readqurantoday/quran** (`https://readqurantoday.com/mcp`): same tools, definitions changed (10 → 10 tools, ~1597 → ~1702 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **kr.co.reevl/reevl-mcp** (`https://reevl.co.kr/api/mcp`): same tools, definitions changed (7 → 7 tools, ~2619 → ~2801 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.remoshift/jobs** (`https://remoshift.com/mcp`): only numbers, dates or IDs in the text changed (5 → 5 tools, ~712 → ~712 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.rocketsloth/rocketsloth** (`https://rocketsloth.ai/mcp`): same tools, definitions changed (14 → 14 tools, ~3206 → ~3459 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.seatsherpa/rides** (`https://seatsherpa.app/mcp`): only numbers, dates or IDs in the text changed (7 → 7 tools, ~1961 → ~1961 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.specgit/docs-agent** (`https://specgit.com/api/agent`): added apply_property_edits, create_collection_note, create_or_update_base, list_properties, propose_property_edits, query_collection, update_properties (31 → 38 tools, ~10950 → ~16483 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **site.aeon-labs/stratify** (`https://stratify-mcp.aeon-labs.site/mcp`): same tools, definitions changed (11 → 11 tools, ~3958 → ~4087 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.structomat/steel** (`https://structomat.com/mcp/`): same tools, definitions changed (13 → 13 tools, ~11990 → ~12078 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.itsryanarmani/surrogacyagencies** (`https://surrogacyagencies.fyi/mcp`): added compare_listings, list_awards, list_people; removed get_course, get_product, get_stats, list_courses, list_product_categories, list_products, list_sources (11 → 7 tools, ~1035 → ~558 tokens) · review: **breaking**, ✗ don't accept as is: 5 breaking changes, and no release versions to check them against (--release old..new).
- **dev.tesseralytics/hyperliquid-data** (`https://tesseralytics.dev/mcp`): same tools, definitions changed (8 → 8 tools, ~4040 → ~4040 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.thecastlemap/castles** (`https://thecastlemap.com/mcp`): same tools, definitions changed (7 → 7 tools, ~901 → ~901 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.uipolish/mcp** (`https://uipolish.com/mcp`): added audit_code (2 → 3 tools, ~438 → ~748 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **xyz.urbangametheory/urban-game-theory** (`https://urbangametheory.xyz/mcp`): same tools, definitions changed (60 → 60 tools, ~44398 → ~44567 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.BKBakker/verified-reality** (`https://verifiedreality.ca/mcp`): same tools, definitions changed (8 → 8 tools, ~2016 → ~2036 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.vetagent/vetagent** (`https://vetagent.dev/mcp`): same tools, definitions changed (3 → 3 tools, ~2931 → ~3127 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.vibe-manufacturing/manufacturer-finder** (`https://vibe-manufacturing.com/api/mcp`): same tools, definitions changed (28 → 28 tools, ~5991 → ~6029 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.vidreno/mcp** (`https://vidreno.com/mcp`): same tools, definitions changed (141 → 141 tools, ~43724 → ~43986 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.aiprofile/answers** (`https://www.aiprofile.com/api/mcp`): same tools, definitions changed (4 → 4 tools, ~876 → ~903 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **no.apier/mcp** (`https://www.apier.no/api/mcp`): added check_company_claims, explain_receipt (24 → 26 tools, ~5800 → ~6214 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.nimitt-IN/india-cyber-regulations** (`https://www.bitscore.in/mcp`): added cyber_weather_headlines (9 → 10 tools, ~2776 → ~4364 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.SoapyRED/freightutils** (`https://www.freightutils.com/api/mcp`): only numbers, dates or IDs in the text changed (29 → 29 tools, ~20722 → ~20722 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.giorgio44/gateonai-mcp** (`https://www.gateonai.com/mcp/`): added shortlist_tools (25 → 26 tools, ~4106 → ~4413 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.hackshop/hackshop-mcp** (`https://www.hackshop.dev/mcp`): added find_build_guides (10 → 11 tools, ~3345 → ~4062 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.orbitfour/domains** (`https://www.orbitfour.com/mcp`): same tools, definitions changed (4 → 4 tools, ~1270 → ~1294 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.revuo/revuo** (`https://www.revuo.ai/api/mcp`): same tools, definitions changed (15 → 15 tools, ~5213 → ~5186 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **net.somantic/immobiliensuche** (`https://www.somantic.net/api/mcp/`): same tools, definitions changed (3 → 3 tools, ~2052 → ~2157 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.test-well/testwell** (`https://www.test-well.com/mcp`): same tools, definitions changed (18 → 18 tools, ~4060 → ~4077 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.yalladeals/deals** (`https://yalladeals.io/mcp`): same tools, definitions changed (5 → 5 tools, ~650 → ~828 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.

### Findings (warn and error, run notes aside)

- new on eu.iotpay/en16931-validator: `session/output-schema` (error)
- new on com.agentdrives/directory: `naming/vague-id` (warn), `session/result-type` (error), `spec/schema` (error), `spec/unknown-method` (error), `spec/version-error` (error)
- new on ai.flora/flora: `apps/app-only-listed` (warn), `instructions/unknown-name` (warn), `naming/vague-id` (warn), `spec/discover-refused` (warn)
- new on com.avedaris/agent-utility-network: `session/tool-error` (warn)
- new on com.theopros/mcp: `session/step-failed` (error), `session/tool-error` (warn)
- new on io.github.augiemazza/varrd: `session/step-failed` (error)
- new on lu.chathome/chathome: `session/tool-error` (warn)
- new on com.googleapis.container/mcp: `menu/nondeterministic` (error), `session/edit` (error)
- new on com.googleapis.developerknowledge/mcp: `session/tool-error` (warn)
- new on ai.hodds/hodds: `write/unannotated` (warn)
- new on ai.instabids/instabids: `instructions/unknown-name` (warn), `session/tool-error` (warn)
- new on com.japandirecttrucks/shop: `auth/discovery` (error)
- new on com.jocktaxes/grok: `session/listen-refused` (warn)
- new on io.github.lilcityholdings-bit/keptvow: `lists/schema` (error)
- new on com.f1ow/f1ow: `session/tool-error` (warn)
- new on io.github.pcfhub/pcfhub: `instructions/unknown-name` (warn)
- new on io.github.richardsolomou/praetorium: `session/tool-error` (warn)
- new on ai.rocketsloth/rocketsloth: `spec/version-error` (error)
- new on dev.tanod/security: `session/step-failed` (error)
- new on io.github.lonniev/tollbooth-oauth2-collector: `session/listen-refused` (warn)
- new on io.github.junoventures/vilabuarque-sampa-br: `session/step-failed` (error)
- new on ai.walnutlink/walnutlink-a-share: `session/step-failed` (error)
- new on com.voydar/voydar: `naming/vague-id` (warn), `session/tool-error` (warn), `spec/server-card` (warn), `spec/unknown-method` (error)
- new on ru.zavod-stanki/cnc-catalog: `session/step-failed` (error)
- gone from io.forthroute/returns: `spec/discover-refused` (warn)
- gone from com.citedindex/mcp: `naming/vague-id` (warn), `session/tool-error` (warn)
- gone from io.github.wygogogo19/robotbase-dev: `write/read-only-mismatch` (warn)
- gone from dev.easeweb/easeweb: `session/step-failed` (error)
- gone from com.fitralo/carriers: `session/tool-error` (warn)
- gone from io.github.aniripsaretro-max/golemreach-heartbeat: `session/tool-error` (warn), `write/unannotated` (warn)
- gone from com.japandirecttrucks/shop: `naming/vague-id` (warn)
- gone from io.github.dstrausser83/db-collab-hub: `write/unannotated` (warn)
- gone from io.github.FindDataTechnology/fd-health-config: `auth/resource-metadata` (warn)
- gone from ru.layero/layero: `spec/discover-refused` (warn)
- gone from ai.noinfra/noinfra-mcp: `naming/client-name` (warn)
- gone from com.tulimoa/platform: `write/unannotated` (warn)
- gone from io.github.Toramo747/mycelix: `session/listen-refused` (warn)
- gone from io.github.jakegallen/poascan: `session/tool-error` (warn)
- gone from com.googleapis.sqladmin/mcp: `menu/connection-variance` (warn), `menu/nondeterministic` (error), `session/edit` (error), `session/edit` (warn)
- gone from com.theagentsindex/mcp: `naming/vague-id` (warn), `session/tool-error` (warn)
- gone from io.github.brandonclark1996-design/toolrank: `naming/vague-id` (warn)
- gone from com.vigilnotary/vigil: `spec/unknown-method` (error)
- gone from io.github.kindrat86/voicelogpro: `write/read-only-mismatch` (warn)
- gone from io.github.CodeWever/wever-labs-products: `naming/vague-id` (warn), `session/step-failed` (error), `spec/server-card` (warn), `write/read-only-mismatch` (warn)
- gone from io.github.northsideventuresllc-sketch/northside-intelligence: `session/tool-error` (warn)
- gone from com.rycrentals/deals: `naming/vague-id` (warn), `session/tool-error` (warn), `write/read-only-mismatch` (warn)

### Registry entries with the wrong URL

1 hosted servers are listed at a URL their own metadata doesn't name, and pass discovery at the one it does: the registry entry is what's wrong, so these aren't counted among the findings above. None new this week.

### stdio: new releases and new servers

817 rechecked: 464 new releases of servers checked before, 353 servers new to the bench. Spec and client findings: 3 releases fixed some, 2 brought new ones.

- fixed in `@iwe-org/mcp@0.39.1` (was `@iwe-org/mcp@0.38.0`): `lists/resource-read-schema`, `lists/schema`
- fixed in `@talonic/mcp@0.1.165` (was `@talonic/mcp@0.1.116`): `session/output-schema`
- fixed in `specprism@3.1.0` (was `specprism@1.9.0`): `spec/extension-id`
- new in `@nowline/mcp@0.16.2` (was `@nowline/mcp@0.15.0`): `apps/app-only-listed` (warn)
- new in `wikivectors@0.32.0` (was `wikivectors@0.4.0`): `lists/resource-read-schema` (error)

### Vendors' own servers

98 this week and 98 last week, 98 in both: 24 new releases, 23 menus changed, 0 started that didn't, 0 stopped.

- new release: `@apify/actors-mcp-server@0.24.0` → `@apify/actors-mcp-server@0.25.1`
- new release: `@azure/mcp@3.0.3` → `@azure/mcp@4.0.0-beta.14`
- new release: `@browserstack/mcp-server@2.9.3` → `@browserstack/mcp-server@2.10.2`
- new release: `@contentful/mcp-server@1.24.9` → `@contentful/mcp-server@1.24.11`
- new release: `@mailgun/mcp-server@2.4.0` → `@mailgun/mcp-server@2.5.0`
- new release: `@mapbox/mcp-server@0.19.0` → `@mapbox/mcp-server@0.20.0`
- new release: `@mastra/mcp-docs-server@1.4.1` → `@mastra/mcp-docs-server@1.4.3`
- new release: `@notionhq/notion-mcp-server@2.6.2` → `@notionhq/notion-mcp-server@2.7.0`
- new release: `@playwright/mcp@0.0.87` → `@playwright/mcp@0.0.88`
- new release: `@sentry/mcp-server@4.8.0` → `@sentry/mcp-server@4.9.0`
- new release: `@shopify/dev-mcp@1.19.7` → `@shopify/dev-mcp@1.19.8`
- new release: `@supabase/mcp-server-supabase@0.21.0` → `@supabase/mcp-server-supabase@0.22.0`
- new release: `@upstash/context7-mcp@4.9.9` → `@upstash/context7-mcp@4.9.15`
- new release: `chrome-devtools-mcp@1.16.0` → `chrome-devtools-mcp@1.17.0`
- new release: `dodopayments-mcp@2.65.0` → `dodopayments-mcp@2.67.0`
- new release: `exa-mcp-server@3.5.2` → `exa-mcp-server@3.7.0`
- new release: `figma-developer-mcp@0.13.2` → `figma-developer-mcp@0.13.3`
- new release: `firebase-tools@15.39.0` → `firebase-tools@16.0.1`
- new release: `firecrawl-mcp@3.43.1` → `firecrawl-mcp@3.46.0`
- new release: `mongodb-mcp-server@3.5.0` → `mongodb-mcp-server@3.6.0`
- new release: `nx-mcp@0.25.4` → `nx-mcp@0.25.5`
- new release: `awslabs.aws-api-mcp-server==1.6.1` → `awslabs.aws-api-mcp-server==1.6.2`
- new release: `awslabs.ecs-mcp-server==0.1.39` → `awslabs.ecs-mcp-server==0.1.40`
- new release: `resend-mcp@2.36.2` → `resend-mcp@2.39.1`
- menu changed: `@apify/actors-mcp-server@0.25.1`: added send-feedback; removed report-problem (15 → 15 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `@azure/mcp@4.0.0-beta.14`: added adme, dashboards, deviceprovisioning, netappfiles, resiliencyagent (69 → 74 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@browserstack/mcp-server@2.10.2`: same tools, definitions changed (50 → 50 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@mapbox/mcp-server@0.20.0`: added get_datasource_tool, get_datasource_upload_tool, list_datasources_tool, query_datasource_tool, restore_datasource_version_tool, upload_datasource_tool (33 → 39 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@paypal/mcp@1.8.1`: same tools, definitions changed (28 → 28 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@playwright/mcp@0.0.88`: same tools, definitions changed (25 → 25 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@sentry/mcp-server@4.9.0`: added create_dashboard, create_explore_saved_query, delete_dashboard, get_explore_saved_query, search_agent_names, update_dashboard, update_explore_saved_query (79 → 86 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `@supabase/mcp-server-supabase@0.22.0`: same tools, definitions changed (37 → 37 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@upstash/context7-mcp@4.9.15`: same tools, definitions changed (2 → 2 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `chrome-devtools-mcp@1.17.0`: added performance_analyze_custom_track (37 → 38 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `firebase-tools@16.0.1`: same tools, definitions changed (19 → 19 tools) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- menu changed: `firecrawl-mcp@3.46.0`: added firecrawl_batch_cancel, firecrawl_batch_create, firecrawl_batch_export, firecrawl_batch_run, firecrawl_batch_status, firecrawl_job_cancel; removed firecrawl_job_create, firecrawl_search_feedback (39 → 43 tools) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- menu changed: `docker.io/mcp/atlassian`: same tools, definitions changed (80 → 80 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `docker.io/mcp/elasticsearch`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `ghcr.io/github/github-mcp-server`: added list_code_quality_findings, update_issue_status (95 → 97 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `grafana/mcp-grafana`: added get_query_schema, list_oncall_escalation_chains, list_oncall_integrations, list_oncall_outgoing_webhooks, query_datasource (84 → 89 tools) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- menu changed: `mongodb-mcp-server@3.6.0`: same tools, definitions changed (27 → 27 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `awslabs.aws-documentation-mcp-server==1.2.8`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `awslabs.aws-pricing-mcp-server==1.1.3`: same tools, definitions changed (9 → 9 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `awslabs.cloudwatch-mcp-server==0.3.2`: same tools, definitions changed (19 → 19 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `awslabs.eks-mcp-server==0.2.6`: same tools, definitions changed (16 → 16 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `langfuse-mcp==0.14.0`: same tools, definitions changed (48 → 48 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `resend-mcp@2.39.1`: added get-domain-connect-link, retry-automation-run, stop-automation (139 → 142 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- new in `@supabase/mcp-server-supabase@0.22.0`: `menu/network-dependent` (warn)
- fixed in `ghcr.io/github/github-mcp-server`: `spec/version-error`
- fixed in `grafana/mcp-grafana`: `instructions/unknown-name`

### Docker's MCP catalog

234 this week and 234 last week, 234 in both: 3 new releases, 9 menus changed, 1 started that didn't, 0 stopped.

- new release: `mcr.microsoft.com/azure-sdk/azure-mcp@sha256:2c647bb37a8db19de7ccf2bb614081e7af7e85f44edd525eb137245622d09485` → `mcr.microsoft.com/azure-sdk/azure-mcp@sha256:746b5ebc469b9827d5a0a08ff64dd8ca7a8792b8210aecc83639fcc73d76bac1`
- new release: `ghcr.io/github/github-mcp-server@sha256:f8ee4dedc7d5c8cb32854ab91cc92a31c55a8a5510708cf8742e9f9427588ca6` → `ghcr.io/github/github-mcp-server@sha256:7eae7f2c66ead4304e5695676cdcb17469fbf3eaa557c1fcb664adb934af7bf6`
- new release: `ghcr.io/jpicklyk/task-orchestrator@sha256:e2218297471b55e77b68c96c335cf6f7dde2f9beaf6cc53102624cfb21465e12` → `ghcr.io/jpicklyk/task-orchestrator@sha256:17fb71a4da8792b39432faad33291b02170dc2adcdaf99ae0ce793ba6c882843`
- now starts: `aywengo/kafka-schema-reg-mcp:stable@sha256:7bf2cb9a319df82bb8b898da164e5e7c35497b813545915ddeb9f778dfda4a53` (40 tools)
- menu changed: `mcp/aks@sha256:6a0948a385b3a85d9d07db61edf59d1d398b4d6ada67e6bd649f6c383a493307`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/atlassian@sha256:ecec36c622798897c4ede7a43b15069dac048d5be13af07aa3320450fe65f953`: same tools, definitions changed (80 → 80 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcr.microsoft.com/azure-sdk/azure-mcp@sha256:746b5ebc469b9827d5a0a08ff64dd8ca7a8792b8210aecc83639fcc73d76bac1`: added adme, dashboards, deviceprovisioning, netappfiles, resiliencyagent (69 → 74 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/desktop-commander@sha256:5df787069e37bbed40b0dd41d4b3589ddd1c1530589efa0b3e41abc833974068`: same tools, definitions changed (26 → 26 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/elasticsearch@sha256:9c978b8277e32be0229e0c2f5c631e4106dd1c9c955ec361814588688582bcfd`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `ghcr.io/github/github-mcp-server@sha256:7eae7f2c66ead4304e5695676cdcb17469fbf3eaa557c1fcb664adb934af7bf6`: added update_issue_status (47 → 48 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/sonarqube@sha256:925c88bc7cab2a1e1025b0bd43f0af504cd8ce1b99e9663ececaca914fb632e7`: same tools, definitions changed (18 → 18 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `ghcr.io/jpicklyk/task-orchestrator@sha256:17fb71a4da8792b39432faad33291b02170dc2adcdaf99ae0ce793ba6c882843`: added decisions_read, decisions_write, report (12 → 15 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `mcp/zscaler-mcp-server@sha256:a3951ea456e1e69925ac8b4d1b5ad1a35b4ee5648cd8104602f7302dac7b806b`: same tools, definitions changed (239 → 239 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- fixed in `ghcr.io/github/github-mcp-server@sha256:7eae7f2c66ead4304e5695676cdcb17469fbf3eaa557c1fcb664adb934af7bf6`: `spec/version-error`
- fixed in `mcp/rust-mcp-filesystem@sha256:0a8d6879a67649fc9801c48e33e39c4f994e5fbfd9b5df8ba7260d63dbc1a242`: `spec/discover-silent`

### Trend

| Week | Hosted | Open | Menus changed | Hosted that fail in a client | stdio rechecked | stdio that fail in a client | Vendor servers listing tools | Vendor menus changed | Docker catalog listing tools | Docker menus changed |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-09 | 2109 | 1120 | 0 | 26 | 1089 | 12 |  |  |  |  |
| 2026-11-15 | 2109 | 1110 | 225 | 28 | 690 | 115 | 78 | 17 | 198 | 7 |
| 2026-11-22 | 2109 | 1119 | 201 | 28 | 703 | 103 | 78 | 17 | 198 | 8 |
| 2026-11-29 | 2109 | 1106 | 211 | 27 | 732 | 2 | 78 | 19 | 195 | 8 |
| 2026-12-06 | 2109 | 1100 | 204 | 26 | 628 | 9 | 78 | 14 | 198 | 7 |
| 2026-12-13 | 2109 | 1088 | 176 | 24 | 814 | 9 | 78 | 22 | 196 | 7 |
| 2026-12-20 | 2109 | 1068 | 183 | 26 | 817 | 11 | 78 | 23 | 197 | 9 |

