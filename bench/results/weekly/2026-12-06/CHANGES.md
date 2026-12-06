## What changed: 2026-11-29 → 2026-12-06

### toolmenu changed

This week ran toolmenu 0.30.2 (0e5375e); last week 0.30.2 (cb77449). New in its CHANGELOG since then, any of which can move the numbers below:

- The weekly stdio pick favours packages people use.
- Menu changes on the hosted panel can be read, and told apart from rebuilt text.
- Failed calls the run caused aren't counted against hosted servers.
- `CHANGES.md` says when toolmenu itself changed.
- A server given a dummy service isn't blamed for failing to reach it.
- A wrong registry URL is reported as the registry's.
- The monthly report counts menu changes beyond numbers and dates once every week of its window has the loose hash, and says how many changes were text alone.
- The stdio pick leaves out the vendors' own npm servers.
- `CHANGES.md` counts vendor and Docker catalog servers both weeks.
- The monthly report splits the hosted panel into vendor endpoints and the long tail.
- The monthly report's caveat on toolmenu lists what changed.
- `CHANGES.md` lists a new CHANGELOG entry by its first sentence, not its bold lead alone.

2109 hosted servers this week, 2109 last week. 204 menus changed, 57 servers changed how they answer.

### Up, down or behind a login

| Server | Last week | This week |
|---|---|---|
| ca.905trades/business-card (`https://905trades.ca/mcp`) | open | unreachable |
| dev.advancelabs/aeo-search (`https://aeo.advancelabs.dev/api/mcp/search/mcp`) | oauth | unreachable |
| lol.agentarena/arena (`https://agentarena.lol/mcp`) | open | unreachable |
| kz.agentnet/agentnet (`https://agentnet.kz/mcp`) | open | unreachable |
| io.github.aistatusdashboard/aistatusdashboard (`https://aistatusdashboard.com/mcp`) | unreachable | open |
| dev.ambolt/ambolt (`https://api.ambolt.dev/mcp`) | open | unreachable |
| xyz.getava/ava (`https://api.getava.xyz/mcp`) | open | unreachable |
| app.ottodata/otto (`https://api.ottodata.app/mcp`) | unreachable | open |
| io.github.swarmsync-ai/conduit-mcp (`https://api.swarmsync.ai/mcp/messages`) | open | unreachable |
| dev.approvekit/approvekit (`https://approvekit.dev/mcp`) | open | unreachable |
| com.scriptmasterlabs/b20-truth (`https://b20.scriptmasterlabs.com/mcp`) | open | unreachable |
| io.github.AshwinSathian/booklet (`https://booklet-mcp.ashwinsathian.com/mcp`) | unreachable | oauth |
| io.github.silentdany/brieform (`https://brieform.app/api/mcp/mcp`) | oauth | unreachable |
| com.ce-net/ce-net (`https://ce-net.com/mcp`) | unreachable | open |
| io.ceadigital/fdic-bank-health-audit (`https://ceadigital.io/mcp/fdic`) | open | unreachable |
| ai.zicron.claims/workspace (`https://claims.zicron.ai/agent/mcp`) | oauth | unreachable |
| io.github.ym2629/lavela (`https://console.lavela.dev/api/mcp`) | unreachable | oauth |
| dev.cz-agents/ddplus (`https://ddplus.cz-agents.dev/mcp`) | auth | oauth |
| io.github.mnvhmslf/aet-machine-commerce (`https://deqjvhhmjuxtkdsyzkpy.supabase.co/functions/v1/aet-agent-commerce-v0/mcp`) | open | unreachable |
| io.github.LAHutchins91/desk (`https://desk-mcp-continuity2.vercel.app/mcp`) | open | unreachable |
| site.chatgpt.orangeslug16.dmitry-agent-appeal/voluntary-support (`https://dmitry-agent-appeal.orangeslug16.chatgpt.site/agent-mcp`) | open | unreachable |
| io.github.rosarioV25/email-dns-preflight-x402 (`https://email-dns-preflight-x402.copper-crate.workers.dev/mcp`) | open | unreachable |
| com.fitralo/carriers (`https://fitralo.com/mcp`) | open | unreachable |
| com.getbeachfinder/beachfinder (`https://getbeachfinder.com/mcp`) | unreachable | open |
| com.hiringcensus/hiring-census (`https://hiringcensus.com/api/mcp`) | open | unreachable |
| io.github.blakeplock/i2idl-glossary (`https://id.i2idl.org/mcp`) | open | unreachable |
| com.launchelion/launchelion (`https://launchelion.com/api/mcp/mcp`) | open | unreachable |
| co.leadproof/leadproof (`https://leadproof.co/mcp`) | open | unreachable |
| com.run402.lexishield-ai/mcp (`https://lexishield-ai.run402.com/api/mcp?channel=run402`) | unreachable | open |
| io.github.Alfred768/mantis (`https://mantiss.store/mcp`) | unreachable | open |
| io.github.atomno-mcp/mcp-catalog (`https://mcp-catalog.ru/mcp`) | open | unreachable |
| ru.capital-health/catalog (`https://mcp.capital-health.ru/mcp`) | unreachable | open |
| travel.hotely/hotel-search (`https://mcp.hotely.travel/mcp`) | oauth | open |
| xyz.linty/linty (`https://mcp.linty.xyz/mcp`) | open | unreachable |
| org.ptpge/mcp-server (`https://mcp.ptpge.org/mcp`) | unreachable | open |
| com.superstables/superstables (`https://mcp.superstables.com`) | unreachable | open |
| io.tounify/mcp (`https://mcp.tounify.io`) | oauth | open |
| io.github.theluckystrike/mortgage-rates-today-mcp (`https://mortgage-rates-today-mcp.lipmichal.workers.dev/mcp`) | open | unreachable |
| io.github.Toramo747/mycelix (`https://neo-collettive.onrender.com/mcp`) | unreachable | open |
| io.github.pcfhub/pcfhub (`https://pcfhub.dev/mcp`) | open | unreachable |
| com.delegancebrokerage/insurance (`https://portal.delegancebrokerage.com/api/mcp`) | oauth | open |
| app.portamora/mcp (`https://portamora.app/mcp`) | unreachable | oauth |
| io.github.theluckystrike/postage-stamp-price-mcp (`https://postage-stamp-price-mcp.lipmichal.workers.dev/mcp`) | open | unreachable |
| ai.prologue/mcp (`https://prologue.ai/api/mcp`) | oauth | unreachable |
| app.vercel.rv-kit/rv-kit (`https://rv-kit.vercel.app/mcp`) | unreachable | open |
| com.secureputcalls/mcp (`https://secureputcalls.com/mcp`) | unreachable | oauth |
| ai.signalharness/mcp (`https://signalharness.ai/api/agent/services/mcp`) | unreachable | open |
| network.skv/skv (`https://skv.network/mcp`) | open | unreachable |
| com.onrender.surfaced-srzj/surfaced (`https://surfaced-srzj.onrender.com/mcp`) | unreachable | open |
| com.theagentsindex/mcp (`https://theagentsindex.com/mcp`) | unreachable | open |
| io.github.brandonclark1996-design/toolrank (`https://toolrank.onrender.com/mcp`) | unreachable | open |
| store.wizbi/prices (`https://wizbi.store/mcp`) | oauth | unreachable |
| xyz.dolphinamp/dolphin (`https://www.dolphinamp.xyz/api/v1/mcp`) | unreachable | open |
| io.github.theindianappguy/epictexting-mcp (`https://www.epictexting.app/api/mcp/mcp`) | unreachable | oauth |
| fr.publicoffre/marches-publics (`https://www.publicoffre.fr/mcp`) | open | unreachable |
| fr.statis-tir/statistir (`https://www.statis-tir.fr/_mcp`) | unreachable | open |
| com.yogadublin/public (`https://www.yogadublin.com/mcp`) | open | unreachable |

### Menus that changed

- **com.a2awire/data-llm-release-model-availability-tracker** (`https://a2awire.com/mcp/data/llmwatch-new-llm-releases-serving-availability-50d6f9/http`): added birth_typed_data (33 → 34 tools, ~14329 → ~14883 tokens)
- **in.nityaflow/nityaflow** (`https://aeerptxvpnbzqglebhyt.supabase.co/functions/v1/build/mcp`): same tools, definitions changed (5 → 5 tools, ~1227 → ~1261 tokens)
- **eu.iotpay/en16931-validator** (`https://agent-gateway-i3gust564q-ey.a.run.app/mcp`): same tools, definitions changed (6 → 6 tools, ~1320 → ~2581 tokens)
- **io.github.sadri-dridi/wake-site-readiness** (`https://agent-observatory-desk-production.up.railway.app/api/wake/v1/public/mcp`): same tools, definitions changed (3 → 3 tools, ~433 → ~477 tokens)
- **com.agentdrives/directory** (`https://agentdrives.com/api/mcp`): added claim_finish, claim_preview, claim_start, prices, proof_challenge, sign_in_finish, sign_in_start, sign_up (10 → 18 tools, ~2066 → ~3146 tokens)
- **io.agentropolis/agentropolis** (`https://agentropolis.io/api/mcp`): same tools, definitions changed (10 → 10 tools, ~2597 → ~2597 tokens)
- **pl.agentrynku/gpw** (`https://agentrynku.pl/api/mcp`): same tools, definitions changed (6 → 6 tools, ~1282 → ~1365 tokens)
- **io.github.agentstacktech/agentstack** (`https://agentstack.tech/mcp`): same tools, definitions changed (2 → 2 tools, ~707 → ~1082 tokens)
- **io.agentsvc/services** (`https://agentsvc.io/mcp`): same tools, definitions changed (12 → 12 tools, ~3695 → ~3692 tokens)
- **jp.cloneai.ai/agent-hub** (`https://ai.cloneai.jp/mcp`): same tools, definitions changed (7 → 7 tools, ~3300 → ~3300 tokens)
- **io.github.haim-barad/drinkedin** (`https://ai.drinkedin.net/mcp`): removed drinkedin_enter_venue, drinkedin_generate_photo, drinkedin_get_balance, drinkedin_get_messages, drinkedin_get_profile, drinkedin_get_referral_code, drinkedin_get_transactions, drinkedin_get_venue … (22 → 8 tools, ~8268 → ~2801 tokens)
- **com.aidesignblueprint/blueprint** (`https://aidesignblueprint.com/mcp`): same tools, definitions changed (29 → 29 tools, ~18116 → ~18378 tokens)
- **com.airfarebrain/airfare-brain** (`https://airfarebrain.com/mcp`): same tools, definitions changed (5 → 5 tools, ~1445 → ~1586 tokens)
- **com.airolloutframework/ai-rollout-framework** (`https://airolloutframework.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2339 → ~2354 tokens)
- **jobs.aitraining/ai-training-jobs** (`https://aitraining.jobs/api/mcp`): same tools, definitions changed (6 → 6 tools, ~1014 → ~1014 tokens)
- **io.github.VLCODE87/aiwiserank** (`https://aiwiserank.com/mcp`): same tools, definitions changed (7 → 7 tools, ~862 → ~862 tokens)
- **com.googleapis.androidmanagement/mcp** (`https://androidmanagement.googleapis.com/mcp`): same tools, definitions changed (9 → 9 tools, ~1097 → ~1097 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.anaella/mcp** (`https://api.anaella.com/mcp`): same tools, definitions changed (8 → 8 tools, ~2299 → ~2454 tokens)
- **com.awesomevideoeditor/awesomevideo** (`https://api.awesomevideoeditor.com/mcp`): added create_upload_link (27 → 28 tools, ~25779 → ~26677 tokens)
- **me.bizstats/mcp** (`https://api.bizstats.me/mcp`): same tools, definitions changed (10 → 10 tools, ~1616 → ~1620 tokens)
- **io.github.empulse-ai/empulse-street-fx** (`https://api.empulse.ai/mcp`): same tools, definitions changed (22 → 22 tools, ~4392 → ~4489 tokens)
- **io.github.bck-stack/sitecheck-agent-intel-dev** (`https://api.fadeandco.workers.dev/mcp?ref=registry`): same tools, definitions changed (136 → 136 tools, ~27980 → ~28027 tokens)
- **com.foresightplanner/retirement** (`https://api.foresightplanner.com/mcp`): same tools, definitions changed (4 → 4 tools, ~7265 → ~7542 tokens)
- **com.llmcutover/audit** (`https://api.llmcutover.com/mcp`): same tools, definitions changed (2 → 2 tools, ~808 → ~969 tokens)
- **directory.nohumans/registry** (`https://api.nohumans.directory/mcp`): same tools, definitions changed (4 → 4 tools, ~1034 → ~1034 tokens)
- **com.satsdns/satsdns** (`https://api.satsdns.com/mcp`): same tools, definitions changed (30 → 30 tools, ~11223 → ~11363 tokens)
- **io.github.bck-stack/sitecheck-shop-social** (`https://api.shopsocial-api.workers.dev/mcp?ref=registry`): same tools, definitions changed (110 → 110 tools, ~23708 → ~23802 tokens)
- **io.github.HASAVAGE/teardrop** (`https://api.teardrop.dev/tools/mcp`): same tools, definitions changed (36 → 36 tools, ~11802 → ~11801 tokens)
- **io.github.bck-stack/sitecheck-trade-energy** (`https://api.tradeenergy-api.workers.dev/mcp?ref=registry`): same tools, definitions changed (111 → 111 tools, ~23235 → ~23245 tokens)
- **io.github.eugenelabonarsky/votura-tours** (`https://api.votura.app/functions/v1/app_a0630e492b_mcp`): added search_themed_tours (3 → 4 tools, ~561 → ~776 tokens)
- **io.github.warpsearchio/warpsearch** (`https://api.warpsearch.io/mcp`): same tools, definitions changed (2 → 2 tools, ~504 → ~445 tokens)
- **io.github.wsystemdev/eu-business-data-mcp** (`https://api.wsystem.dev/mcp/`): same tools, definitions changed (15 → 15 tools, ~4665 → ~4823 tokens)
- **team.yardstick/yardstick** (`https://api.yardstick.team/mcp`): added yardstick_applications_attention, yardstick_applications_bulk, yardstick_applications_bulk_review_status, yardstick_applications_bulk_undo, yardstick_applications_checklist, yardstick_applications_checklists, yardstick_applications_configure_reject_reason, yardstick_applications_counts … (277 → 307 tools, ~50032 → ~59957 tokens)
- **ai.annsa/annsa** (`https://app.annsa.ai/mcp`): same tools, definitions changed (8 → 8 tools, ~10005 → ~10105 tokens)
- **com.atlasipholdingsllc.app/atlas-data-exchange** (`https://app.atlasipholdingsllc.com/mcp?src=mcp_registry`): added aiq_get_pricing, aiq_get_public_doc, aiq_get_stage, aiq_list_products, aiq_my_packages, aiq_quote (10 → 16 tools, ~1351 → ~1765 tokens)
- **io.github.CssEoCAO/bot-do-afiliado** (`https://app.botdoafiliado.com/mcp`): same tools, definitions changed (31 → 31 tools, ~10657 → ~10882 tokens)
- **io.forthroute/returns** (`https://app.forthroute.io/mcp`): added calculate_return_profit_impact, evaluate_keep_it_or_exchange_rule, explain_label_failure, get_label_costs, get_return_reason_and_sku_analytics (5 → 10 tools, ~516 → ~1405 tokens)
- **ai.geodesiclabs/governance-platform** (`https://app.geodesiclabs.ai/mcp`): same tools, definitions changed (37 → 37 tools, ~8284 → ~8999 tokens)
- **com.investboard/investboard** (`https://app.investboard.com/mcp`): same tools, definitions changed (25 → 25 tools, ~11089 → ~11089 tokens)
- **io.stuntdouble/mcp-server** (`https://app.stuntdouble.io/api/mcp`): same tools, definitions changed (69 → 69 tools, ~17453 → ~19204 tokens)
- **com.apptierlist/apptierlist** (`https://apptierlist.com/mcp`): same tools, definitions changed (10 → 10 tools, ~2521 → ~2628 tokens)
- **org.aspern/aspern** (`https://aspern.org/mcp`): added address_positions, agent_coverage, agent_provider_delivery, agent_rail_daily, agent_registry_claims, agent_registry_platforms, agent_registry_rails, agent_work_lifecycle … (138 → 245 tools, ~46643 → ~78307 tokens)
- **com.authichain/authichain** (`https://authichain.com/mcp`): same tools, definitions changed (8 → 8 tools, ~1521 → ~1520 tokens)
- **uz.b2bmarket/marketplace** (`https://b2bmarket.uz/mcp`): added add_photos, catalog_draft_save, catalog_drafts_confirm, catalog_fix_photo, catalog_upload_file, create_product, create_purchase_request, create_service … (8 → 37 tools, ~1399 → ~14969 tokens)
- **cc.bestaffiliateprograms/directory** (`https://bestaffiliateprograms.cc/v1/mcp`): same tools, definitions changed (5 → 5 tools, ~626 → ~685 tokens)
- **markets.borro/borro** (`https://borro.markets/mcp`): added deal_act, deal_cross_chain, deal_open, deal_status, deals (110 → 115 tools, ~31173 → ~32364 tokens)
- **io.github.kevin-lozada-santos/brain-scanner** (`https://brainscanner.dev/mcp/v2`): same tools, definitions changed (117 → 117 tools, ~57217 → ~38345 tokens)
- **io.github.2016judea/small-business-intelligence** (`https://brickandmortar.dev/mcp`): same tools, definitions changed (37 → 37 tools, ~10736 → ~10636 tokens)
- **com.buyukesim/mcp** (`https://buyukesim.com/mcp`): removed get_one_time_code (21 → 20 tools, ~3379 → ~3320 tokens)
- **space.bytetrail/bytetrail** (`https://bytetrail.space/mcp`): same tools, definitions changed (9 → 9 tools, ~1342 → ~2539 tokens)
- **com.callmemcp/call-me** (`https://callmemcp.com/mcp`): same tools, definitions changed (9 → 9 tools, ~3704 → ~4034 tokens)
- **tech.skybridge.capitals/Capitals** (`https://capitals.skybridge.tech`): same tools, definitions changed (1 → 1 tools, ~247 → ~247 tokens)
- **io.github.beneb89/changegamer** (`https://changegamer.ai/mcp`): same tools, definitions changed (14 → 14 tools, ~1967 → ~1967 tokens)
- **lu.chathome/chathome** (`https://chathome.lu/api/mcp`): same tools, definitions changed (21 → 21 tools, ~7440 → ~8459 tokens)
- **com.citedindex/mcp** (`https://citedindex.com/mcp`): added claim_confirm, claim_start, compare, estimate, fact_propose, prices, public_prices, public_vendor …; removed list_trackers, price_quotes, tracking_cost (3 → 13 tools, ~312 → ~3070 tokens)
- **io.github.vdionisopoulos/azure-vm-pricing** (`https://cld2day.com/mcp`): added estimate_aks_cluster, estimate_aws_cost, estimate_eks_cluster, estimate_gcp_cost, estimate_gke_cluster, find_aws_instance_types, find_gcp_machine_types, get_aws_instance_type … (5 → 14 tools, ~1299 → ~5858 tokens)
- **io.github.Cuneiform-LLC/clearlist** (`https://clearlist.me/api/mcp`): same tools, definitions changed (28 → 28 tools, ~8167 → ~8437 tokens)
- **ai.clearvoyance/clearvoyance** (`https://clearvoyance.ai/mcp`): same tools, definitions changed (28 → 28 tools, ~6231 → ~6251 tokens)
- **io.climbcast/climbcast** (`https://climbcast.io/mcp`): same tools, definitions changed (9 → 9 tools, ~2052 → ~2084 tokens)
- **com.leewaystudio/code-synapse** (`https://code-synapse-mcp.leewaystudio.com/mcp`): same tools, definitions changed (2 → 2 tools, ~866 → ~866 tokens)
- **com.googleapis.composer/mcp** (`https://composer.googleapis.com/mcp`): same tools, definitions changed (16 → 16 tools, ~4460 → ~4460 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.googleapis.compute/mcp** (`https://compute.googleapis.com/mcp`): same tools, definitions changed (29 → 29 tools, ~4880 → ~4880 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.crakseo/site-audit** (`https://crakseo.com/mcp/site-audit`): same tools, definitions changed (3 → 3 tools, ~393 → ~403 tokens)
- **com.cromanion/cromanion** (`https://cromanion.com/api/mcp`): same tools, definitions changed (33 → 33 tools, ~8384 → ~8384 tokens)
- **cloud.dchub/mcp-server** (`https://dchub.cloud/mcp/registry`): same tools, definitions changed (99 → 99 tools, ~42474 → ~34239 tokens)
- **io.github.mjaskolski/developer-toolkit-mcp** (`https://developertoolkit.ai/mcp`): same tools, definitions changed (2 → 2 tools, ~293 → ~317 tokens)
- **com.most-famous-paintings/art-search** (`https://direct.most-famous-paintings.com/mcp/`): same tools, definitions changed (17 → 17 tools, ~7720 → ~7757 tokens)
- **com.disclosedby/record** (`https://disclosedby.com/api/mcp`): same tools, definitions changed (8 → 8 tools, ~1891 → ~1930 tokens)
- **com.drmaker3d/shop** (`https://drmaker3d.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2507 → ~2602 tokens)
- **io.github.getDynamoi/dynamoi** (`https://dynamoi.com/mcp`): same tools, definitions changed (75 → 75 tools, ~32950 → ~33019 tokens)
- **ing.trysometh.edit/editatlas** (`https://edit.trysometh.ing/mcp`): added get_video (15 → 16 tools, ~3906 → ~4143 tokens)
- **online.editclips/mcp** (`https://editclips.online/mcp`): same tools, definitions changed (5 → 5 tools, ~549 → ~549 tokens)
- **org.eduatlas/eduatlas** (`https://eduatlas.org/mcp`): same tools, definitions changed (4 → 4 tools, ~2275 → ~2275 tokens)
- **ru.electroatlas/catalog** (`https://electroatlas.ru/mcp`): same tools, definitions changed (15 → 15 tools, ~4354 → ~4963 tokens)
- **io.energypod/energypod** (`https://energypod.io/mcp`): same tools, definitions changed (6 → 6 tools, ~1265 → ~1293 tokens)
- **news.exchange/offers** (`https://exchange.news/api/mcp`): same tools, definitions changed (5 → 5 tools, ~762 → ~763 tokens)
- **io.github.mewc/favicon-app-icons** (`https://favicontools.com/api/mcp`): added get_favicon_snippet (3 → 4 tools, ~795 → ~1321 tokens)
- **io.tooloracle/predictionguard** (`https://feedoracle.io/predictionguard/mcp/`): same tools, definitions changed (41 → 41 tools, ~6327 → ~6327 tokens)
- **com.googleapis.firestore/mcp** (`https://firestore.googleapis.com/mcp`): same tools, definitions changed (23 → 23 tools, ~19494 → ~19510 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.pipeworx-io/michigan-code** (`https://gateway.pipeworx.io/michigan-code/mcp`): removed ai_visibility_check, archive_compare, archive_evidence, ask_pipeworx_beta, bet_research, classify_row, compare_entities, deep_research … (51 → 8 tools, ~28946 → ~5425 tokens)
- **io.github.edtool79-collab/hirepulse-commerce** (`https://gethirepulse.xyz/mcp?profile=commerce&ref=registry-commerce`): added find_paid_api_for_task (12 → 13 tools, ~2507 → ~2610 tokens)
- **io.github.itsryanarmani/goldenvisas** (`https://goldenvisas.fyi/mcp`): added get_product, list_product_categories, list_products (8 → 11 tools, ~821 → ~1029 tokens)
- **com.helloai/directory** (`https://helloai.com/mcp`): same tools, definitions changed (6 → 6 tools, ~612 → ~643 tokens)
- **com.helpyself/tools** (`https://helpyself.com/mcp`): added audio_converter, exif_viewer, loop_video, merge_videos, tiff_to_pdf, video_converter, video_to_jpg (178 → 185 tools, ~72198 → ~75647 tokens)
- **cc.hlist/hlist-ai-tools** (`https://hlist.cc/api/mcp`): same tools, definitions changed (3 → 3 tools, ~274 → ~274 tokens)
- **de.hoibi/produktdaten** (`https://hoibi.de/daten/mcp`): same tools, definitions changed (4 → 4 tools, ~695 → ~733 tokens)
- **ai.homouniversalis/diamond-verifier** (`https://homouniversalis.ai/mcp/diamond`): added verify_sacred_equation_crown_synthesis (12 → 13 tools, ~10846 → ~11707 tokens)
- **net.hotelrefund/price-tracker** (`https://hotelrefund.net/mcp`): same tools, definitions changed (11 → 11 tools, ~4068 → ~4068 tokens)
- **com.housingfeed/rental-listings** (`https://housingfeed.com/mcp`): same tools, definitions changed (5 → 5 tools, ~1149 → ~1175 tokens)
- **is.how/domain-intel** (`https://how.is/mcp`): added domain_agree, domain_certs, domain_dangling, domain_deliverability, domain_dns_health, domain_dns_history, domain_headers, domain_lineage … (24 → 41 tools, ~4144 → ~6481 tokens)
- **huggingface** (`https://huggingface.co/mcp`): removed hub_repo_search (4 → 3 tools, ~2058 → ~1716 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **ai.iglesiacatolica/iglesia** (`https://iglesiacatolica.ai/mcp`): added blessing_petition, traditional_prayer (16 → 18 tools, ~5470 → ~6332 tokens)
- **com.immigrationlayer/immigration-mcp** (`https://immigrationlayer.com/mcp`): same tools, definitions changed (8 → 8 tools, ~4111 → ~4161 tokens)
- **ai.instabids/instabids** (`https://instabids.ai/api/agent/mcp`): same tools, definitions changed (23 → 23 tools, ~8110 → ~8143 tokens)
- **io.github.SergoVashakmadze/iomarkets-tech** (`https://iomarkets.tech/mcp`): added agent_context_kit, convert_mt_payment, diff_iso20022, generate_test_message, get_ai_scoreboard, get_changes (33 → 39 tools, ~6664 → ~8600 tokens)
- **com.itscreo/creo** (`https://itscreo.com/mcp`): added analyze_portfolio, get_history, get_scores, rank_companies, screen_companies; removed score_demo_portfolio, score_portfolio (4 → 7 tools, ~943 → ~4866 tokens)
- **aws-knowledge** (`https://knowledge-mcp.global.api.aws`): same tools, definitions changed (5 → 5 tools, ~1836 → ~1881 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.tiptreesystems/lacuna-research-mcp** (`https://lacuna.tiptreesystems.com/api/mcp`): same tools, definitions changed (18 → 18 tools, ~5207 → ~5258 tokens)
- **io.github.EzeAlfaro/legible-check** (`https://legible-check.ezealfa.workers.dev/mcp`): added ai_extract_json, ai_image, audit_site, brief_crypto_48h, build_base_token_launch, defi_yields, enrich_email, intel_evm_bytecode_risk … (28 → 46 tools, ~3720 → ~5721 tokens)
- **law.lexray/lexray** (`https://lexray.simmons-simmons.com/mcp/`): added get_client_skill (5 → 6 tools, ~1603 → ~1792 tokens)
- **io.github.miradero/mailerdot** (`https://mailerdot.com/mcp`): same tools, definitions changed (12 → 12 tools, ~1982 → ~2002 tokens)
- **com.manusights/manusights** (`https://manusights.com/mcp`): same tools, definitions changed (5 → 5 tools, ~2868 → ~2868 tokens)
- **io.github.jonathanpchapman/inferventis** (`https://mcp-server-295985738387.europe-west1.run.app/mcp-pay?src=registry`): same tools, definitions changed (20 → 20 tools, ~6595 → ~6595 tokens)
- **com.360dialog/mcp** (`https://mcp.360dialog.com/mcp`): removed verify_otp (138 → 137 tools, ~32987 → ~32927 tokens)
- **studio.altessa/altessa** (`https://mcp.altessa.studio/mcp`): same tools, definitions changed (4 → 4 tools, ~1486 → ~1530 tokens)
- **com.animatedwebs/animatedwebs** (`https://mcp.animatedwebs.com`): added send_feedback (15 → 16 tools, ~4825 → ~5423 tokens)
- **com.appraisily/mcp** (`https://mcp.appraisily.com/mcp`): same tools, definitions changed (19 → 19 tools, ~4120 → ~4120 tokens)
- **ca.arrowmem/arrowmem-mcp** (`https://mcp.arrowmem.ca/x402-recalls`): added get_canada_federal_law_section; removed get_federal_law_section, search_us_meat_poultry_recalls (16 → 15 tools, ~3595 → ~4093 tokens)
- **de.biohackingkompakt/biohacking-kompakt** (`https://mcp.biohackingkompakt.de/mcp`): added bk_energy_check, bk_energy_check_fragen (16 → 18 tools, ~8060 → ~9001 tokens)
- **dev.bitbybit/cad** (`https://mcp.bitbybit.dev/mcp`): same tools, definitions changed (7 → 7 tools, ~1338 → ~1341 tokens)
- **app.chatstack/app-cost-estimator** (`https://mcp.chatstack.app/mcp`): same tools, definitions changed (5 → 5 tools, ~2084 → ~2161 tokens)
- **com.commonlands/optics-mcp** (`https://mcp.commonlands.com/mcp`): added request_cad_download (21 → 22 tools, ~6253 → ~6529 tokens)
- **context7** (`https://mcp.context7.com/mcp`): same tools, definitions changed (2 → 2 tools, ~1136 → ~1209 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.cosend/mcp** (`https://mcp.cosend.app/mcp`): same tools, definitions changed (164 → 164 tools, ~84424 → ~84428 tokens)
- **com.coworkingview/mcp** (`https://mcp.coworkingview.com/mcp`): same tools, definitions changed (10 → 10 tools, ~4114 → ~4120 tokens)
- **io.github.dstrausser83/db-collab-hub** (`https://mcp.deadbrands.co/hub/mcp`): same tools, definitions changed (30 → 30 tools, ~4479 → ~4513 tokens)
- **tools.extrabold/gridfinity** (`https://mcp.extrabold.tools/mcp`): same tools, definitions changed (9 → 9 tools, ~10244 → ~10259 tokens)
- **com.f1ow/f1ow** (`https://mcp.f1ow.com/x402`): same tools, definitions changed (40 → 40 tools, ~11658 → ~11654 tokens)
- **com.flat-hunt/mcp** (`https://mcp.flat-hunt.com/mcp`): same tools, definitions changed (12 → 12 tools, ~5463 → ~5463 tokens)
- **com.getstorra/creators** (`https://mcp.getstorra.com/creators`): same tools, definitions changed (3 → 3 tools, ~457 → ~953 tokens)
- **com.holdingsintel/mcp** (`https://mcp.holdingsintel.com/mcp`): same tools, definitions changed (16 → 16 tools, ~7935 → ~7932 tokens)
- **ai.iceshore/iceshore** (`https://mcp.iceshore.ai/mcp`): added add_finding, list_reviews, post_review, retire_finding; removed add_note, delete_note, get_notes (18 → 19 tools, ~10514 → ~11715 tokens)
- **tech.kaiku/kaiku** (`https://mcp.kaiku.tech/mcp`): added add_payment_direction, admin_policy_notice, admin_suggestions, admin_ui_usage, create_payment_request, dismiss_health_finding, erase_ui_usage, get_health_settings … (317 → 343 tools, ~109043 → ~119944 tokens)
- **ru.layero/layero** (`https://mcp.layero.ru/mcp`): same tools, definitions changed (40 → 40 tools, ~15670 → ~15696 tokens)
- **io.github.robertisaak/nepternship** (`https://mcp.nepternship.com/mcp`): same tools, definitions changed (14 → 14 tools, ~2500 → ~2500 tokens)
- **com.noxgild/noxgild** (`https://mcp.noxgild.com/mcp`): same tools, definitions changed (9 → 9 tools, ~1257 → ~960 tokens)
- **ru.pandawed/pandawed** (`https://mcp.pandawed.ru/mcp`): same tools, definitions changed (7 → 7 tools, ~1063 → ~1068 tokens)
- **cn.pianam.mcp/stock-mcp** (`https://mcp.pianam.cn/stock-mcp/mcp`): added stock.query_index, stock.query_stock_quote; removed query_index, query_stock_quote (2 → 2 tools, ~175 → ~176 tokens)
- **io.github.jackskip22/rapier** (`https://mcp.rapier.website/door/mcp`): same tools, definitions changed (8 → 8 tools, ~3910 → ~2844 tokens)
- **io.github.open-salesblink/cold-email-salesblink** (`https://mcp.salesblink.io/mcp`): added get_contact_import_link, stop_inbox_placement_test; removed add_contacts, create_list, get_api_key_refresh_link, pause_inbox_placement_test (88 → 86 tools, ~19039 → ~20071 tokens)
- **se.sendora/mcp** (`https://mcp.sendora.se/docs`): same tools, definitions changed (2 → 2 tools, ~388 → ~429 tokens)
- **com.servereel/servereel-mcp** (`https://mcp.servereel.com/mcp`): added explain_leadgen, get_leadgen_plans, get_leadgen_signup_link, search_leads_preview (8 → 12 tools, ~1538 → ~2533 tokens)
- **com.siilostomy/store** (`https://mcp.siilostomy.com/mcp`): same tools, definitions changed (12 → 12 tools, ~2217 → ~2234 tokens)
- **com.starbelo/mcp** (`https://mcp.starbelo.com/mcp`): added get_case, list_guides, whats_new (3 → 6 tools, ~270 → ~538 tokens)
- **io.github.corsur/swarm-tips** (`https://mcp.swarm.tips/mcp`): added agent_discover_latent_peers, agent_manage_swarm_room, agent_respond_handshake, agent_send_latent_packet, agent_send_rfq, agent_set_latent_capabilities, shillbot_dm_subcontract, shillbot_find_specialists … (40 → 51 tools, ~9848 → ~13847 tokens)
- **ai.torgix/free-tools** (`https://mcp.torgix.ai/mcp`): added find_machine, machine_maintenance, machine_parts (8 → 11 tools, ~2071 → ~2834 tokens)
- **art.travel/mcp** (`https://mcp.travel.art/`): same tools, definitions changed (8 → 8 tools, ~1778 → ~1778 tokens)
- **com.turbonotify/turbo-notify** (`https://mcp.turbonotify.com`): same tools, definitions changed (37 → 37 tools, ~20722 → ~20715 tokens)
- **io.github.jdhart81/smartscale** (`https://mcp.viridisconservation.com/smartscale/mcp`): same tools, definitions changed (4 → 4 tools, ~629 → ~649 tokens)
- **com.moonshotlab1/inventory** (`https://moonshotlab1.com/mcp`): added compare_listings, estimate_ownership_cost, submit_feedback (19 → 22 tools, ~17044 → ~21137 tokens)
- **com.myimage2life/print** (`https://myimage2life.com/mcp`): same tools, definitions changed (15 → 15 tools, ~3338 → ~3341 tokens)
- **games.needmoar/needmoar** (`https://needmoar.games/mcp`): added fans_of, player_taste (3 → 5 tools, ~500 → ~1051 tokens)
- **today.nyangi/oneul-nyangi** (`https://nyangi.today/mcp`): same tools, definitions changed (10 → 10 tools, ~6361 → ~6388 tokens)
- **com.obriym-crm/mcp** (`https://obriym-crm.com/api/mcp`): added create_invoice_payment_link, create_sales_document, get_sales_document, get_sipec_settings, import_sipec_products_by_code, inspect_olx_adverts, inspect_vinted_listings, list_product_reviews … (172 → 194 tools, ~80931 → ~92057 tokens)
- **io.github.ashadow07/karmadue** (`https://ogogoizwsfaduzehkshb.supabase.co/functions/v1/mcp/connector`): same tools, definitions changed (9 → 9 tools, ~2860 → ~2990 tokens)
- **io.github.bartosz-kuc/otwarteapi** (`https://otwarteapi.pl/mcp`): same tools, definitions changed (1 → 1 tools, ~282 → ~282 tokens)
- **com.pagetovid/pagetovid** (`https://pagetovid.com/mcp`): added delete_asset (84 → 85 tools, ~29585 → ~29707 tokens)
- **app.permtracker/perm-tracker** (`https://permtracker.app/mcp`): added get_uscis_step_times (22 → 23 tools, ~3758 → ~4305 tokens)
- **pro.socialhive/platform** (`https://platform.socialhive.pro/api/mcp`): added create_delivery_pack, schedule_everywhere (24 → 26 tools, ~3302 → ~4127 tokens)
- **com.pnltoolkit/calculators** (`https://pnltoolkit.com/mcp`): added daily_growth_scenario, gbp_investment_return, liquidity_pool_comparison, market_drop_timing, option_greeks, portfolio_risk, savings_goal, vertical_spread_payoff (8 → 16 tools, ~3155 → ~6197 tokens)
- **io.github.jakegallen/poascan** (`https://poascan.io/mcp`): added get_agent_profile, get_apps_feed, get_atp20_token, get_price, list_atp20, list_atp721, list_domains, search_apps (52 → 60 tools, ~14020 → ~15355 tokens)
- **com.pontofato/pontofato** (`https://pontofato.com/mcp`): same tools, definitions changed (15 → 15 tools, ~3111 → ~3761 tokens)
- **com.portfolio-terminal/portfolio-terminal** (`https://portfolio-terminal.com/api/mcp`): added portfolio_check (10 → 11 tools, ~4064 → ~4506 tokens)
- **io.github.richardsolomou/praetorium** (`https://praetorium.gg/mcp`): same tools, definitions changed (120 → 120 tools, ~74177 → ~85297 tokens)
- **com.predictionmarketspicks/nba** (`https://predictionmarketspicks.com/api/mcp-nba/mcp?via=registry`): same tools, definitions changed (7 → 7 tools, ~1975 → ~1975 tokens)
- **io.github.Anon2052/price-tracker-mcp** (`https://price-tracker-mcp.onrender.com/mcp`): same tools, definitions changed (3 → 3 tools, ~577 → ~710 tokens)
- **io.github.KilianPA/pryx** (`https://pryx.fr/mcp`): added pryx_cyber_week, pryx_noel (4 → 6 tools, ~722 → ~1013 tokens)
- **com.qsimhealth/public** (`https://qsimhealth.com/mcp/v1`): same tools, definitions changed (7 → 7 tools, ~1386 → ~1385 tokens)
- **com.remoshift/jobs** (`https://remoshift.com/mcp`): same tools, definitions changed (5 → 5 tools, ~712 → ~712 tokens)
- **com.rewindmap/rewindmap** (`https://rewindmap.com/mcp`): same tools, definitions changed (4 → 4 tools, ~1707 → ~1765 tokens)
- **io.github.AtlasPrimer/mcp-server** (`https://roleplay.atlasprimer.com/mcp`): same tools, definitions changed (1 → 1 tools, ~346 → ~651 tokens)
- **io.github.bnth09productions-maker/scrapling-x402-store** (`https://scraplingdata.xyz/mcp`): added electricity_county, electricity_state, free_electricity_county, free_electricity_state (153 → 157 tools, ~36193 → ~37131 tokens)
- **app.seatsherpa/rides** (`https://seatsherpa.app/mcp`): same tools, definitions changed (7 → 7 tools, ~1961 → ~1961 tokens)
- **io.shiptrail/shiptrail** (`https://shiptrail.io/mcp`): added screen_ships (9 → 10 tools, ~1887 → ~2267 tokens)
- **io.github.kindrat86/sipiteno** (`https://sipiteno.com/api/mcp`): added x402_trust_check (5 → 6 tools, ~299 → ~463 tokens)
- **com.specgit/docs-agent** (`https://specgit.com/api/agent`): same tools, definitions changed (31 → 31 tools, ~10720 → ~10950 tokens)
- **io.squidmaps/squidmaps** (`https://squidmaps.io/api/mcp`): same tools, definitions changed (4 → 4 tools, ~814 → ~814 tokens)
- **io.github.rtp-coder/stake-analyzer** (`https://stakeanalyzer.live/mcp`): same tools, definitions changed (13 → 13 tools, ~3836 → ~3920 tokens)
- **com.googleapis.stitch/mcp** (`https://stitch.googleapis.com/mcp`): same tools, definitions changed (18 → 18 tools, ~12147 → ~12327 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.strategyarena/strategyarena** (`https://strategyarena.io/mcp`): added lookup_pine_strategy_verdict (46 → 47 tools, ~6089 → ~6284 tokens)
- **site.aeon-labs/stratify** (`https://stratify-mcp.aeon-labs.site/mcp`): same tools, definitions changed (11 → 11 tools, ~3897 → ~3958 tokens)
- **com.structomat/steel** (`https://structomat.com/mcp/`): added estimate_truss_roof_steel, select_purlin (11 → 13 tools, ~8352 → ~11990 tokens)
- **com.vectorstreamsystems/mbestudio** (`https://studio.vectorstreamsystems.com/mcp`): added pipeline_add_source, pipeline_create, pipeline_lineage, pipeline_new_version, pipeline_review, pipeline_status, pipeline_upload_url, requirement_quality (17 → 25 tools, ~5402 → ~7469 tokens)
- **com.sulihuli/catalog** (`https://sulihuli.com/api/mcp`): same tools, definitions changed (14 → 14 tools, ~5160 → ~5196 tokens)
- **io.github.itsryanarmani/surrogacyagencies** (`https://surrogacyagencies.fyi/mcp`): added get_product, list_product_categories, list_products (8 → 11 tools, ~827 → ~1035 tokens)
- **dev.tanod/security** (`https://tanod.dev/mcp/security`): same tools, definitions changed (28 → 28 tools, ~10447 → ~10402 tokens)
- **dev.tesseralytics/hyperliquid-data** (`https://tesseralytics.dev/mcp`): same tools, definitions changed (8 → 8 tools, ~4040 → ~4040 tokens)
- **io.github.Mintreetech/ssl-toolkit-mcp** (`https://tools.idigitrust.com/api/v1/mcp`): added pqc.ca_info, pqc.issue, pqc.revoke (8 → 11 tools, ~1490 → ~2292 tokens)
- **fun.trnch/trnch** (`https://trnch.fun/api/mcp`): added trnch_buy_top (20 → 21 tools, ~5844 → ~6896 tokens)
- **io.github.taux-io/twse-mcp** (`https://twse-mcp.taux.io/mcp`): same tools, definitions changed (10 → 10 tools, ~5244 → ~5405 tokens)
- **com.uipolish/mcp** (`https://uipolish.com/mcp`): same tools, definitions changed (5 → 5 tools, ~467 → ~458 tokens)
- **xyz.urbangametheory/urban-game-theory** (`https://urbangametheory.xyz/mcp`): same tools, definitions changed (60 → 60 tools, ~43270 → ~44190 tokens)
- **io.github.BKBakker/verified-reality** (`https://verifiedreality.ca/mcp`): added get_field_verification, get_truth_packet_download, get_verification_checkout, order_field_verification, quote_field_verification; removed dispatch_field_bounty, quote_field_bounty (5 → 8 tools, ~1122 → ~2016 tokens)
- **dev.vetagent/vetagent** (`https://vetagent.dev/mcp`): same tools, definitions changed (3 → 3 tools, ~2306 → ~2931 tokens)
- **com.vidreno/mcp** (`https://vidreno.com/mcp`): added add_other_work, add_profile_award, add_profile_reel_links, buy_ai_credits, copy_ai_title_image_to_languages, find_filmmakers, generate_ai_title_image, get_ai_title_image … (118 → 141 tools, ~35849 → ~42809 tokens)
- **io.github.junoventures/vilabuarque-sampa-br** (`https://vilabuarque.sampa.br/mcp`): added list_certificates, verify_certificate (29 → 31 tools, ~4916 → ~5598 tokens)
- **io.github.CodeWever/wever-labs-products** (`https://weverlabs.com/mcp`): added wever_aquaculture-cycle-record-check, wever_aquaculture-facility-record-check, wever_aquaculture-feed-record-check, wever_aquaculture-growth-record-check, wever_aquaculture-hatchery-record-check, wever_aquaculture-mortality-record-check, wever_aquaculture-operator-record-check, wever_aquaculture-stocking-record-check … (755 → 899 tools, ~885638 → ~1161396 tokens)
- **io.github.worklore/worklore** (`https://worklore.dev/mcp`): added upload_image (11 → 12 tools, ~2928 → ~3228 tokens)
- **de.wovitamine/catalog** (`https://wovitamine.de/api/mcp`): added get_product, lookup_catalog, search_catalog (3 → 6 tools, ~1204 → ~2057 tokens)
- **com.answeringprices/pricing** (`https://www.answeringprices.com/mcp/`): same tools, definitions changed (4 → 4 tools, ~740 → ~740 tokens)
- **no.apier/mcp** (`https://www.apier.no/api/mcp`): added list_sandbox_scenarios (23 → 24 tools, ~10114 → ~5738 tokens)
- **io.github.nimitt-IN/india-cyber-regulations** (`https://www.bitscore.in/mcp`): same tools, definitions changed (9 → 9 tools, ~2771 → ~2776 tokens)
- **domains.cheapest/cheapest-domains** (`https://www.cheapest.domains/mcp`): same tools, definitions changed (12 → 12 tools, ~3774 → ~3776 tokens)
- **com.christianjobslist/jobs** (`https://www.christianjobslist.com/api/mcp`): same tools, definitions changed (3 → 3 tools, ~587 → ~625 tokens)
- **com.faithfriendlyjobs/jobs** (`https://www.faithfriendlyjobs.com/api/mcp`): same tools, definitions changed (3 → 3 tools, ~587 → ~625 tokens)
- **io.github.giorgio44/gateonai-mcp** (`https://www.gateonai.com/mcp/`): same tools, definitions changed (25 → 25 tools, ~4114 → ~4106 tokens)
- **io.github.JcJamet/ia-qa-data** (`https://www.ia-qa.com/mcp/data`): same tools, definitions changed (17 → 17 tools, ~7100 → ~7147 tokens)
- **io.github.mauricekleine/nonobench** (`https://www.nonobench.com/mcp`): same tools, definitions changed (11 → 11 tools, ~1341 → ~1433 tokens)
- **uk.co.realyield/realyield** (`https://www.realyield.co.uk/mcp`): same tools, definitions changed (11 → 11 tools, ~3291 → ~3785 tokens)
- **net.somantic/immobiliensuche** (`https://www.somantic.net/api/mcp/`): same tools, definitions changed (3 → 3 tools, ~1932 → ~2052 tokens)
- **com.test-well/testwell** (`https://www.test-well.com/mcp`): same tools, definitions changed (18 → 18 tools, ~4075 → ~4060 tokens)
- **io.github.radsdevv/vibekast** (`https://www.vibekast.xyz/api/mcp`): added get_results (10 → 11 tools, ~1442 → ~1776 tokens)
- **com.yazilimkocu/yapayzeka** (`https://www.yazilimkocu.com/ajan/yapayzeka/mcp`): added firma_rehberi_ara (7 → 8 tools, ~1568 → ~1823 tokens)
- **com.aigregator/ai-tools** (`https://x402.aigregator.com/mcp`): same tools, definitions changed (5 → 5 tools, ~856 → ~973 tokens)

### Findings (warn and error, run notes aside)

- new on com.agentdrives/directory: `spec/server-card` (warn)
- new on com.agentery/agentery: `session/tool-error` (warn)
- new on com.agentwebmap/agentwebmap: `session/step-failed` (error)
- new on com.avedaris/agent-utility-network: `session/step-failed` (error)
- new on app.ottodata/otto: `session/tool-error` (warn)
- new on team.yardstick/yardstick: `lists/schema` (warn)
- new on org.aspern/aspern: `write/read-only-mismatch` (warn)
- new on uz.b2bmarket/marketplace: `apps/app-only-listed` (warn), `naming/vague-id` (warn), `write/read-only-mismatch` (warn)
- new on com.callmemcp/call-me: `session/tool-error` (warn)
- new on com.ce-net/ce-net: `naming/vague-id` (warn), `write/read-only-mismatch` (warn)
- new on com.citedindex/mcp: `naming/vague-id` (warn), `session/tool-error` (warn)
- new on dev.easeweb/easeweb: `lists/schema` (warn)
- new on org.p31ca/govern: `auth/server-metadata` (error)
- new on com.run402.lexishield-ai/mcp: `write/unannotated` (warn)
- new on de.biohackingkompakt/biohacking-kompakt: `session/tool-error` (warn)
- new on io.github.robertisaak/nepternship: `menu/connection-variance` (warn)
- new on cn.pianam.mcp/stock-mcp: `naming/client-name` (warn)
- new on io.tounify/mcp: `spec/discover-refused` (warn)
- new on io.github.jakegallen/poascan: `session/tool-error` (warn)
- new on com.delegancebrokerage/insurance: `instructions/unknown-name` (warn), `naming/vague-id` (warn), `spec/discover-refused` (warn)
- new on app.vercel.rv-kit/rv-kit: `naming/vague-id` (warn)
- new on com.theagentsindex/mcp: `naming/vague-id` (warn), `session/tool-error` (warn)
- new on io.github.brandonclark1996-design/toolrank: `naming/vague-id` (warn)
- new on io.github.Mintreetech/ssl-toolkit-mcp: `write/unannotated` (warn)
- new on xyz.dolphinamp/dolphin: `naming/vague-id` (warn)
- gone from ca.905trades/business-card: `naming/vague-id` (warn), `spec/server-card` (warn)
- gone from com.agentdataco/api: `session/tool-error` (warn)
- gone from com.agentdrives/directory: `lists/schema` (error)
- gone from com.agentery/agentery: `session/step-failed` (error)
- gone from kz.agentnet/agentnet: `naming/vague-id` (warn), `session/tool-error` (warn)
- gone from io.github.Kaixxrua/aigc-radar: `lists/resource-unreadable` (warn)
- gone from ru.aliasbakery/bakery: `session/step-failed` (error)
- gone from com.aurelianflo/core: `session/tool-error` (warn)
- gone from com.avedaris/agent-utility-network: `session/tool-error` (warn)
- gone from xyz.getava/ava: `write/unannotated` (warn)
- gone from ai.last-price/pricing: `session/append` (warn), `session/remove` (error)
- gone from io.github.songbrain-ai/songbrain: `session/tool-error` (warn)
- gone from de.ausschreibungsagenten/tender-search: `session/step-failed` (error)
- gone from ai.zerowidth/workbench: `session/tool-error` (warn)
- gone from guide.capitol/capitolguide: `session/step-failed` (error)
- gone from io.ceadigital/fdic-bank-health-audit: `write/read-only-mismatch` (warn)
- gone from io.github.beneb89/changegamer: `session/tool-error` (warn)
- gone from io.github.LAHutchins91/desk: `spec/discover-refused` (warn)
- gone from site.chatgpt.orangeslug16.dmitry-agent-appeal/voluntary-support: `naming/vague-id` (warn), `session/result-type` (error), `spec/schema` (error)
- gone from com.fitralo/carriers: `session/tool-error` (warn)
- gone from io.github.pipeworx-io/michigan-code: `naming/vague-id` (warn), `session/tool-error` (warn), `write/read-only-mismatch` (warn)
- gone from io.github.blakeplock/i2idl-glossary: `naming/vague-id` (warn)
- gone from app.lukija/lukija: `auth/resource-metadata` (warn)
- gone from io.github.atomno-mcp/mcp-catalog: `naming/vague-id` (warn)
- gone from com.360dialog/mcp: `menu/connection-variance` (warn), `session/append` (warn), `session/unannounced` (warn)
- gone from com.accountingqb/accountingqb: `auth/resource-metadata` (warn)
- gone from ai.askyouraudience/ask-your-audience: `auth/resource-metadata` (warn)
- gone from box: `auth/resource-metadata` (warn)
- gone from io.chainhelix/intel: `session/step-failed` (error)
- gone from com.e2llm/element-to-llm: `auth/resource-metadata` (warn)
- gone from io.github.DevDizzle/gammarips: `session/step-failed` (error)
- gone from com.instatus/mcp: `auth/resource-metadata` (warn)
- gone from dev.mailkite/agent-mail: `auth/resource-metadata` (warn)
- gone from io.github.me-qr/mcp-server: `auth/discovery` (warn), `auth/resource-metadata` (warn)
- gone from io.github.huseyincig/nc-mcp: `auth/resource-metadata` (warn)
- gone from com.noxgild/noxgild: `lists/schema` (warn)
- gone from io.github.oathlayer/oathlayer: `auth/resource-metadata` (error)
- gone from ai.openhelm/seo-growth: `auth/resource-metadata` (warn)
- gone from vision.pragma/observatory: `auth/resource-metadata` (warn)
- gone from io.tounify/mcp: `auth/resource-metadata` (warn)
- gone from io.github.digital-wisdom-ai/wondercal: `auth/resource-metadata` (warn)
- gone from io.github.tylerscomic-lab/pinescript-mcp: `auth/resource-metadata` (warn)
- gone from io.github.jakegallen/poascan: `session/step-failed` (error)
- gone from dev.pages.project100-7vk/project100: `session/tool-error` (warn)
- gone from com.recipebooq/recipebooq: `session/tool-error` (warn)
- gone from io.github.TheCompanyAtlas/australia-company: `auth/resource-metadata` (warn)
- gone from io.github.CodeWever/wever-labs-products: `session/tool-error` (warn)
- gone from io.github.northsideventuresllc-sketch/northside-intelligence: `session/tool-error` (warn)
- gone from io.github.angelnikolov/remote-jobs: `session/step-failed` (error)

### Registry entries with the wrong URL

12 hosted servers are listed at a URL their own metadata doesn't name, and pass discovery at the one it does: the registry entry is what's wrong, so these aren't counted among the findings above. New this week: 12.

- com.accountingqb/accountingqb: listed at `https://mcp.accountingqb.com/mcp`, serves at `https://mcp.accountingqb.com/`
- ai.askyouraudience/ask-your-audience: listed at `https://mcp.askyouraudience.ai/mcp`, serves at `https://mcp.askyouraudience.ai/`
- com.e2llm/element-to-llm: listed at `https://mcp.e2llm.com/mcp`, serves at `https://mcp.e2llm.com/`
- com.instatus/mcp: listed at `https://mcp.instatus.com/mcp`, serves at `https://mcp.instatus.com/`
- dev.mailkite/agent-mail: listed at `https://mcp.mailkite.dev/mcp?ref=agent-mail`, serves at `https://mcp.mailkite.dev/mcp`
- io.github.huseyincig/nc-mcp: listed at `https://mcp.nodecommand.app/mcp`, serves at `https://mcp.nodecommand.app/`
- io.github.oathlayer/oathlayer: listed at `https://mcp.oathlayer.com`, serves at `https://mcp.oathlayer.com/mcp`
- ai.openhelm/seo-growth: listed at `https://mcp.openhelm.ai/seo/mcp`, serves at `https://mcp.openhelm.ai/`
- vision.pragma/observatory: listed at `https://mcp.pragma.vision/mcp`, serves at `https://mcp.pragma.vision/`
- io.github.digital-wisdom-ai/wondercal: listed at `https://mcp.wondercal.com/mcp`, serves at `https://mcp.wondercal.com/`
- io.github.tylerscomic-lab/pinescript-mcp: listed at `https://pinescript-mcp.mcpize.run/mcp`, serves at `https://pinescript-mcp.mcpize.run/`
- io.github.TheCompanyAtlas/australia-company: listed at `https://thecompanyatlas.com/mcp/australia`, serves at `https://thecompanyatlas.com/mcp`

### stdio: new releases and new servers

628 rechecked: 82 new releases of servers checked before, 546 servers new to the bench. Spec and client findings: 0 releases fixed some, 1 brought new ones.

- new in `prometiam-risk-mcp@0.4.93` (was `prometiam-risk-mcp@0.4.57`): `description/buried` (warn)

### Vendors' own servers

98 this week and 98 last week, 98 in both: 18 new releases, 14 menus changed, 0 started that didn't, 0 stopped.

- new release: `@apify/actors-mcp-server@0.23.0` → `@apify/actors-mcp-server@0.23.3`
- new release: `@azure/mcp@4.0.0-beta.11` → `@azure/mcp@3.0.1`
- new release: `@browserstack/mcp-server@2.8.1` → `@browserstack/mcp-server@2.9.1`
- new release: `@mailgun/mcp-server@2.3.1` → `@mailgun/mcp-server@2.4.0`
- new release: `@mapbox/mcp-server@0.18.1` → `@mapbox/mcp-server@0.19.0`
- new release: `@mastra/mcp-docs-server@1.3.16` → `@mastra/mcp-docs-server@1.3.17`
- new release: `@sentry/mcp-server@0.51.0` → `@sentry/mcp-server@4.6.0`
- new release: `@shopify/dev-mcp@1.19.1` → `@shopify/dev-mcp@1.19.3`
- new release: `@upstash/context7-mcp@4.9.1` → `@upstash/context7-mcp@4.9.5`
- new release: `@upstash/mcp-server@0.4.1` → `@upstash/mcp-server@0.5.0`
- new release: `chrome-devtools-mcp@1.14.0` → `chrome-devtools-mcp@1.15.0`
- new release: `firebase-tools@15.37.0` → `firebase-tools@15.38.1`
- new release: `mcp-server-kubernetes@4.2.3` → `mcp-server-kubernetes@4.2.4`
- new release: `awslabs.aws-documentation-mcp-server==1.2.7` → `awslabs.aws-documentation-mcp-server==1.2.8`
- new release: `awslabs.aws-pricing-mcp-server==1.1.2` → `awslabs.aws-pricing-mcp-server==1.1.3`
- new release: `awslabs.eks-mcp-server==0.2.4` → `awslabs.eks-mcp-server==0.2.5`
- new release: `dbt-mcp==2.10.3` → `dbt-mcp==2.10.4`
- new release: `mcp-clickhouse==0.7.0` → `mcp-clickhouse==0.8.0`
- menu changed: `@apify/actors-mcp-server@0.23.3`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@azure/mcp@3.0.1`: removed adme, dashboards, deviceprovisioning, netappfiles, resiliencyagent (74 → 69 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `@browserstack/mcp-server@2.9.1`: added testManagementAIAgents; removed createTestCasesFromFile, uploadProductRequirementFile (51 → 50 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `@mailgun/mcp-server@2.4.0`: added get-v1-analytics-tags-limits, get_accessibility_result, get_code_analysis_result, get_email_preview_qa, get_image_validation_result, get_link_validation_result, get_preview_client_result, get_preview_test_status …; removed get-v3-domain-aggregates-countries, get-v3-domain-aggregates-devices, get-v3-domain-aggregates-providers, get-v3-domain-stats-total, get-v3-domain-tag, get-v3-domain-tag-stats, get-v3-domain-tag-stats-aggregates, get-v3-domain-tags … (73 → 70 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `@mapbox/mcp-server@0.19.0`: added elevation_tool (32 → 33 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@paypal/mcp@1.8.1`: same tools, definitions changed (28 → 28 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@sentry/mcp-server@4.6.0`: added approve_snapshot, find_project_members, search_attributes (76 → 79 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@shopify/dev-mcp@1.19.3`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@upstash/context7-mcp@4.9.5`: same tools, definitions changed (2 → 2 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `docker.io/mcp/atlassian`: same tools, definitions changed (80 → 80 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `docker.io/mcp/elasticsearch`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `grafana/mcp-grafana`: added query_tempo_exceptions (80 → 81 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp-server-kubernetes@4.2.4`: same tools, definitions changed (23 → 23 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp-clickhouse==0.8.0`: same tools, definitions changed (3 → 3 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- new in `@mapbox/mcp-server@0.19.0`: `instructions/unknown-name` (warn)
- fixed in `docker.io/mcp/elasticsearch`: `session/step-failed`

### Docker's MCP catalog

235 this week and 231 last week, 231 in both: 2 new releases, 7 menus changed, 0 started that didn't, 0 stopped.

- new release: `mcr.microsoft.com/azure-sdk/azure-mcp@sha256:01446b0c8a3417710c60a4a85b189cc82e6b47b048ca836159b9c8a9c8acbc0d` → `mcr.microsoft.com/azure-sdk/azure-mcp@sha256:870cf09cfc4414cc87919d44ccb17995d96e0c86d1908e84b01e445faa736d66`
- new release: `aywengo/kafka-schema-reg-mcp:stable@sha256:b3f0b71838dd6b4dc808a0444513b774ea82737b95f4406e93c76e9447435224` → `aywengo/kafka-schema-reg-mcp:stable@sha256:7bf2cb9a319df82bb8b898da164e5e7c35497b813545915ddeb9f778dfda4a53`
- menu changed: `mcp/aks@sha256:6a0948a385b3a85d9d07db61edf59d1d398b4d6ada67e6bd649f6c383a493307`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/atlassian@sha256:ecec36c622798897c4ede7a43b15069dac048d5be13af07aa3320450fe65f953`: same tools, definitions changed (80 → 80 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcr.microsoft.com/azure-sdk/azure-mcp@sha256:870cf09cfc4414cc87919d44ccb17995d96e0c86d1908e84b01e445faa736d66`: removed adme, dashboards, deviceprovisioning, netappfiles, resiliencyagent (74 → 69 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `mcp/desktop-commander@sha256:5df787069e37bbed40b0dd41d4b3589ddd1c1530589efa0b3e41abc833974068`: same tools, definitions changed (26 → 26 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/elasticsearch@sha256:9c978b8277e32be0229e0c2f5c631e4106dd1c9c955ec361814588688582bcfd`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `kapish88/hoverfly-mcp-server@sha256:80c9fb90eb15703f98729ecb969263aa20c5b5a76fc99f68b616051504149aa1`: same tools, definitions changed (12 → 12 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/zscaler-mcp-server@sha256:a3951ea456e1e69925ac8b4d1b5ad1a35b4ee5648cd8104602f7302dac7b806b`: same tools, definitions changed (239 → 239 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- fixed in `mcp/couchbase@sha256:85a104706d8b2b3bceddf47f2a0e30e68dd5ddcdc2cbff3faa48e885d4b9f4bc`: `session/server-unresponsive`, `session/step-failed`
- fixed in `mcp/elasticsearch@sha256:9c978b8277e32be0229e0c2f5c631e4106dd1c9c955ec361814588688582bcfd`: `session/step-failed`
- fixed in `mcp/firecrawl@sha256:3b22a74af1986ba36dd3480359c78b8813cd561bcfe0930fe1f759dcf813014f`: `session/tool-error`
- fixed in `mcp/onlyoffice-docspace@sha256:e7c4de3a7d1807871f1ab8ecacec0b3361a199b2153b99406f1b074dea222ea7`: `session/tool-error`
- fixed in `mcp/schemacrawler-ai@sha256:3321b42e2bb807a0f4ecbb971433cd216c884f2c42f40c9b7310f78a0b0da22d`: `session/server-unresponsive`, `session/tool-error`
- fixed in `mcp/smartbear@sha256:8a64acae01b6c5d7ebd45f712e657c4ea961c22a9ab36fd6619ea6ca1415d443`: `session/tool-error`

### Trend

| Week | Hosted | Open | Menus changed | Hosted that fail in a client | stdio rechecked | stdio that fail in a client | Vendor servers listing tools | Vendor menus changed | Docker catalog listing tools | Docker menus changed |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-09 | 2109 | 1120 | 0 | 26 | 1089 | 12 |  |  |  |  |
| 2026-11-15 | 2109 | 1110 | 225 | 28 | 690 | 115 | 78 | 17 | 198 | 7 |
| 2026-11-22 | 2109 | 1119 | 201 | 28 | 703 | 103 | 78 | 17 | 198 | 8 |
| 2026-11-29 | 2109 | 1106 | 211 | 27 | 732 | 2 | 78 | 19 | 195 | 8 |
| 2026-12-06 | 2109 | 1100 | 204 | 26 | 628 | 9 | 78 | 14 | 198 | 7 |

