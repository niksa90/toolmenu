## What changed: 2026-12-20 → 2026-12-27

### toolmenu changed

This week ran toolmenu 0.34.0 (c65f154); last week 0.33.2 (b12fc50). New in its CHANGELOG since then, any of which can move the numbers below:

- `diff` and `review` judge what a tool returns.
- `diff` and `review` judge limits on values.
- `diff` reads more spellings as the same schema: `allOf` around one schema (pydantic), an enum written as a `oneOf` of titled `const`s, `const` and a one-value `enum`, a type list and the `anyOf` that says the same, a pair of strings as a tuple or as a list of two, all six types and no type at all.
- `session --call-everything` makes up values the schema accepts: strings that match the `pattern`, `format` and lengths, numbers within bounds, arrays as long as `minItems`, and parameters behind a `$ref` or `allOf`.
- The SDK client's rejection of a 2026-07-28 result says which clients it reaches.

2109 hosted servers this week, 2109 last week. 194 menus changed (185 beyond numbers, dates and IDs), 33 servers changed how they answer.

### Up, down or behind a login

| Server | Last week | This week |
|---|---|---|
| io.github.Qumge/37soul-mcp (`https://37soul.com/mcp`) | oauth | unreachable |
| ru.aliasbakery/bakery (`https://aliasbakery.ru/mcp`) | open | unreachable |
| sh.aboard/aboard (`https://api.aboard.sh/mcp`) | open | unreachable |
| io.trovest/trovest (`https://api.trovest.io/mcp`) | oauth | unreachable |
| io.github.iamalanlui/apipay (`https://apifare.com/mcp`) | open | unreachable |
| io.github.moncef00327-cloud/quantum-aether (`https://ather-quatum.cloud/mcp`) | unreachable | open |
| io.github.sanjaysgk/can-immune (`https://canelib.erc.monash.edu/mcp`) | open | unreachable |
| mk.dex/bluedex (`https://dex.mk/mcp`) | open | unreachable |
| io.github.robdomain/doti-mcp (`https://doti.my/api/ai/mcp`) | unreachable | open |
| com.fitralo/carriers (`https://fitralo.com/mcp`) | unreachable | open |
| com.getziztu/ziztu-planner (`https://getziztu.com/mcp/planner`) | oauth | unreachable |
| com.grabient/grabient (`https://grabient.com/mcp`) | oauth | open |
| com.japandirecttrucks/shop (`https://japandirecttrucks.com/mcp`) | auth | open |
| cloud.kodshop/catalog (`https://kodshop.cloud/mcp`) | open | unreachable |
| com.run402.lexishield-ai/mcp (`https://lexishield-ai.run402.com/api/mcp?channel=run402`) | open | unreachable |
| dev.llms-txt-validator/llms-txt-validator (`https://llms-txt-validator.dev/mcp`) | unreachable | open |
| io.github.FindDataTechnology/fd-health-config (`https://mcp.finddatatech.cloud/fd-health-config/mcp`) | unreachable | oauth |
| dev.housedata/zillow (`https://mcp.housedata.dev/mcp`) | open | oauth |
| io.scorecard/mcp (`https://mcp.scorecard.io/mcp`) | oauth | unreachable |
| com.meetkatalis/katalis (`https://meetkatalis.com/mcp`) | open | unreachable |
| io.studiomeyer/meetmyagent (`https://meetmyagent.io/mcp`) | oauth | open |
| app.portamora/mcp (`https://portamora.app/mcp`) | oauth | unreachable |
| io.github.AlgoFalgo/propertylabs (`https://propertylabs.org/mcp`) | open | unreachable |
| io.github.Reachpad/reachpad-mcp (`https://reachpad.dev/mcp`) | open | unreachable |
| network.skv/skv (`https://skv.network/mcp`) | open | unreachable |
| ru.slidesweb/slidesweb (`https://slidesweb.ru/mcp`) | unreachable | oauth |
| com.specgit/docs-agent (`https://specgit.com/api/agent`) | open | oauth |
| io.sqlguard/sqlguard (`https://sqlguard-io.fly.dev/mcp/stream`) | open | unreachable |
| com.textforagents/duty-and-rest-for-agents (`https://textforagents.com/products/duty-and-rest-for-agents/mcp`) | open | unreachable |
| io.github.theyond/jobs (`https://theyond.com/mcp`) | open | unreachable |
| io.github.explorium-ai/vibeprospecting (`https://vibeprospecting.explorium.ai/mcp`) | auth | unreachable |
| ai.walnutlink/walnutlink-a-share (`https://walnutlink.ai/mcp`) | open | unreachable |
| ru.zavod-stanki/cnc-catalog (`https://zavod-stanki.ru/mcp`) | open | unreachable |

### Menus that changed

- **com.3dtexel/mcp** (`https://3dtexel.com/wp-json/3dtexel-api/v1/mcp`): removed generate_3d_model (17 → 16 tools, ~2949 → ~2336 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **in.nityaflow/nityaflow** (`https://aeerptxvpnbzqglebhyt.supabase.co/functions/v1/build/mcp`): same tools, definitions changed (5 → 5 tools, ~1262 → ~1320 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.aeoinspector/aeo-inspector** (`https://aeoinspector.com/mcp`): same tools, definitions changed (5 → 5 tools, ~1118 → ~1176 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.Nutshell2000/agent-data-tools-everyday** (`https://agent-data-tools.revmesh2074.workers.dev/mcp/everyday`): same tools, definitions changed (26 → 26 tools, ~5948 → ~6005 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.agentdrives/directory** (`https://agentdrives.com/api/mcp`): removed email_confirm, login_link, pay_order, verify_certificate (50 → 46 tools, ~9396 → ~9514 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes (and 3 below error), and no release versions to check them against (--release old..new).
- **ai.agentroam/agentroam** (`https://agentroam.ai/api/mcp`): same tools, definitions changed (11 → 11 tools, ~1514 → ~1587 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.agentropolis/agentropolis** (`https://agentropolis.io/api/mcp`): only numbers, dates or IDs in the text changed (10 → 10 tools, ~2597 → ~2597 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **pl.agentrynku/gpw** (`https://agentrynku.pl/api/mcp`): added get_mcp_usage, record_card_event (91 → 93 tools, ~10759 → ~11081 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.flora/flora** (`https://agents.flora.ai/mcp`): same tools, definitions changed (72 → 72 tools, ~38802 → ~39134 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.agentstacktech/agentstack** (`https://agentstack.tech/mcp`): same tools, definitions changed (2 → 2 tools, ~924 → ~924 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.agentsvc/services** (`https://agentsvc.io/mcp`): only numbers, dates or IDs in the text changed (12 → 12 tools, ~3970 → ~3970 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **jp.cloneai.ai/agent-hub** (`https://ai.cloneai.jp/mcp`): only numbers, dates or IDs in the text changed (7 → 7 tools, ~3300 → ~3300 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **cn.com.ihaola/health-checkup-planner** (`https://ai.ihaola.com.cn/api/mcp/haola-pe`): added contact_profile_bind, corp_hotline, plan_preview, reservation_caution, schedule_query (25 → 30 tools, ~3964 → ~5178 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.aidesignblueprint/blueprint** (`https://aidesignblueprint.com/mcp`): same tools, definitions changed (29 → 29 tools, ~18378 → ~18402 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.airfarebrain/airfare-brain** (`https://airfarebrain.com/mcp`): same tools, definitions changed (5 → 5 tools, ~1586 → ~1586 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.airolloutframework/ai-rollout-framework** (`https://airolloutframework.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2317 → ~2365 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **jobs.aitraining/ai-training-jobs** (`https://aitraining.jobs/api/mcp`): added get_specialist_rubrics (10 → 11 tools, ~1790 → ~1997 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **xyz.apexfaucet/apex-web** (`https://apexfaucet.xyz/api/mcp/web`): added dispatch_intent_route, shopify_csv_preflight, web_change_diff (46 → 49 tools, ~8810 → ~9311 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.amfionhq/front-desk-setup** (`https://api.amfionhq.com/v1/setup/mcp`): same tools, definitions changed (5 → 5 tools, ~665 → ~662 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.avedaris/agent-utility-network** (`https://api.avedaris.com/mcp`): added base64_decode, base64_encode, company_quick_check, counterparty_preflight, data_clean_pipeline, delivery_proof, dns_lookup, domain_http_probe … (15 → 42 tools, ~2498 → ~9813 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.awesomevideoeditor/awesomevideo** (`https://api.awesomevideoeditor.com/mcp`): added style_to_ass (28 → 29 tools, ~26798 → ~27294 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bannerify/bannerify** (`https://api.bannerify.co/mcp`): same tools, definitions changed (8 → 8 tools, ~3778 → ~3827 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **me.bizstats/mcp** (`https://api.bizstats.me/mcp`): same tools, definitions changed (10 → 10 tools, ~1620 → ~2019 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.chartercaptain/charter-captain** (`https://api.chartercaptain.com/mcp/mcp`): same tools, definitions changed (10 → 10 tools, ~2269 → ~2424 tokens) · review: **breaking**, ✗ don't accept as is: 14 breaking changes, and no release versions to check them against (--release old..new).
- **com.codepostalpro/postal-codes** (`https://api.codepostalpro.com/mcp`): same tools, definitions changed (7 → 7 tools, ~1247 → ~1329 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **pro.dcast/dcast** (`https://api.dcast.pro/mcp`): added approve_stream_chat_message, create_room_poll, create_webhook, delete_booking_cohorts_cohort_id, delete_booking_cohorts_cohort_id_videos_cv_id, delete_booking_products_id, delete_bridges_destinations_dest_id, delete_bridges_id …; removed dcast_call_operation, dcast_delete_operation, dcast_describe_operation, dcast_find_operation, dcast_read_operation, reveal_stream_key (51 → 246 tools, ~10404 → ~51945 tokens) · review: **breaking**, ✗ don't accept as is: 3 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.empulse-ai/empulse-street-fx** (`https://api.empulse.ai/mcp`): added get_expected, get_why (22 → 24 tools, ~4521 → ~5131 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-agent-intel-dev** (`https://api.fadeandco.workers.dev/mcp?ref=registry`): added sports_sportytrader (136 → 137 tools, ~28061 → ~28456 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.insumermodel/insumer** (`https://api.insumermodel.com/mcp`): added insumer_ask (10 → 11 tools, ~7183 → ~7378 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **xyz.mailgi/mailgi** (`https://api.mailgi.xyz/mcp`): added billing_claim_link, lease_available, lease_list, lease_mailbox_create, lease_release, lease_start, own_domain_add, own_domain_get … (70 → 82 tools, ~6454 → ~7525 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **directory.nohumans/registry** (`https://api.nohumans.directory/mcp`): same tools, definitions changed (4 → 4 tools, ~1259 → ~1258 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.optionwhales/options-flow** (`https://api.optionwhales.io/mcp`): added price_with_unusual_trades (37 → 38 tools, ~5374 → ~5616 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-shop-social** (`https://api.shopsocial-api.workers.dev/mcp?ref=registry`): added ecommerce_whatnot (110 → 111 tools, ~23901 → ~24191 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.theopros/mcp** (`https://api.theopros.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2637 → ~2776 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-trade-energy** (`https://api.tradeenergy-api.workers.dev/mcp?ref=registry`): added energy_california_cap_and_trade (111 → 112 tools, ~23292 → ~23569 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.tradingcalendars/holidays** (`https://api.tradingcalendars.com/mcp`): same tools, definitions changed (22 → 22 tools, ~5369 → ~6059 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.trillboards/dooh** (`https://api.trillboards.com/mcp`): added close_fleet_enrollment, get_fleet_enrollment, list_enrollment_profiles, preview_fleet_enrollment, retry_fleet_enrollment, start_fleet_enrollment (114 → 120 tools, ~48010 → ~55734 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.bck-stack/sitecheck-web-intel** (`https://api.webintel-api.workers.dev/mcp?ref=registry`): added education_qs_world_rankings, health_who_disease_outbreaks (129 → 131 tools, ~23278 → ~23841 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.soxoa/afterglow-checklists** (`https://api.withafterglow.com/mcp`): added prepare_session_packet, triage_separation_week (3 → 5 tools, ~309 → ~568 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **team.yardstick/yardstick** (`https://api.yardstick.team/mcp`): same tools, definitions changed (268 → 268 tools, ~38881 → ~39068 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **ai.annsa/annsa** (`https://app.annsa.ai/mcp`): same tools, definitions changed (8 → 8 tools, ~10495 → ~10834 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.CssEoCAO/bot-do-afiliado** (`https://app.botdoafiliado.com/mcp`): same tools, definitions changed (31 → 31 tools, ~10939 → ~10951 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.augiemazza/varrd** (`https://app.varrd.com/mcp`): same tools, definitions changed (13 → 13 tools, ~2893 → ~2937 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.arammayhem/arammayhem** (`https://arammayhem.com/mcp`): same tools, definitions changed (7 → 7 tools, ~761 → ~801 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.asia-pulse/asia-pulse** (`https://asia-pulse.com/mcp`): same tools, definitions changed (10 → 10 tools, ~1478 → ~1518 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **org.aspern/aspern** (`https://aspern.org/mcp`): added agent_activity_change, agent_activity_tiers, agent_supplier_detail, agent_top_payer_loss, agent_traders_after_costs, agent_work_ends, amm_venue, amm_venues … (320 → 452 tools, ~109320 → ~186019 tokens) · review: **safe**, ✓ safe to accept: 7 breaking changes, none at or above error, and no new finding at or above error.
- **com.hortosapp/au** (`https://au.hortosapp.com/mcp`): same tools, definitions changed (2 → 2 tools, ~350 → ~372 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.authichain/authichain** (`https://authichain.com/mcp`): added discover_services, get_dpp_workspace_checkout, quote_service (8 → 11 tools, ~1520 → ~1963 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **uz.b2bmarket/marketplace** (`https://b2bmarket.uz/mcp`): same tools, definitions changed (39 → 39 tools, ~17376 → ~17376 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.backpr/data** (`https://backpr.com/ai/mcp`): added calculate_card_fees, calculate_payment_plan, define_term, estimate_backpr_price, find_answer, find_custom_products, find_statistic, get_backpr_updates … (10 → 23 tools, ~2205 → ~6080 tokens) · review: **safe**, ✓ safe to accept: 1 breaking change, none at or above error, and no new finding at or above error.
- **cc.bestaffiliateprograms/directory** (`https://bestaffiliateprograms.cc/v1/mcp`): added find_publishers (9 → 10 tools, ~1604 → ~1954 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **org.bibooks/bibooks** (`https://bibooks.org/mcp`): same tools, definitions changed (5 → 5 tools, ~1423 → ~1423 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **kr.bidon/bidon** (`https://bidon.kr/api/mcp`): added draft_buy_request (5 → 6 tools, ~1479 → ~1752 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **tech.skybridge.capitals/Capitals** (`https://capitals.skybridge.tech`): same tools, definitions changed (1 → 1 tools, ~247 → ~247 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.carragent/carragent** (`https://carragent.com/api/mcp`): same tools, definitions changed (4 → 4 tools, ~556 → ~572 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.ce-net/ce-net** (`https://ce-net.com/mcp`): added find, foreman_connect, foreman_talk, use; removed account_get, account_update, agent_leave, agent_me, agents_find, app_create, app_publish, apps_search … (305 → 14 tools, ~22117 → ~2302 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.beneb89/changegamer** (`https://changegamer.ai/mcp`): only numbers, dates or IDs in the text changed (14 → 14 tools, ~1967 → ~1967 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.socraticstatic/chart-color-system** (`https://chart-color-mcp.vercel.app/mcp`): same tools, definitions changed (4 → 4 tools, ~1742 → ~1742 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **lu.chathome/chathome** (`https://chathome.lu/api/mcp`): added get_over_the_years (22 → 23 tools, ~10288 → ~10617 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.childadhd/library** (`https://childadhd.ai/api/mcp/v1`): same tools, definitions changed (7 → 7 tools, ~1049 → ~1095 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **co.pixelcove/citation-tracker** (`https://citation-tracker.pixelcove.co/mcp`): removed citation_tracker_monitor_cancel, citation_tracker_monitor_status (3 → 1 tools, ~445 → ~238 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.clawdmkt/marketplace** (`https://clawdmkt.com/api/mcp`): same tools, definitions changed (16 → 16 tools, ~5272 → ~5492 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.climbcast/climbcast** (`https://climbcast.io/mcp`): same tools, definitions changed (9 → 9 tools, ~2117 → ~2117 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.crakseo/site-audit** (`https://crakseo.com/mcp/site-audit`): same tools, definitions changed (3 → 3 tools, ~403 → ~403 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.pages.datanest-stores/store** (`https://datanest-stores.com/mcp`): added get_reference_snippet (7 → 8 tools, ~1474 → ~1883 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **cloud.dchub/mcp-server** (`https://dchub.cloud/mcp/registry`): same tools, definitions changed (99 → 99 tools, ~34428 → ~34791 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.drmaker3d/shop** (`https://drmaker3d.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2609 → ~2633 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.JohnJackHouzi/droit-francais** (`https://droit.studjoow.com/mcp`): same tools, definitions changed (13 → 13 tools, ~1990 → ~2040 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.getDynamoi/dynamoi** (`https://dynamoi.com/mcp`): added dynamoi_preview_smart_link; removed dynamoi_attach_shop_order_video, dynamoi_audit_youtube_channel, dynamoi_get_youtube_channel_data, dynamoi_manage_youtube_draft, dynamoi_prepare_shop_rebuy_checkout, dynamoi_replace_shop_promotion_video, dynamoi_restart_shop_promotion, dynamoi_start_youtube_channel_link (76 → 69 tools, ~35220 → ~31522 tokens) · review: **breaking**, ✗ don't accept as is: 10 breaking changes, and no release versions to check them against (--release old..new).
- **com.realevr.estates/estates** (`https://estates.realevr.com/mcp`): same tools, definitions changed (4 → 4 tools, ~481 → ~627 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.factstable/factstable** (`https://factstable.com/mcp`): added check_text, uk_rates (8 → 10 tools, ~1797 → ~2418 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **com.filingdesk/data** (`https://filingdesk.com/api/mcp`): same tools, definitions changed (8 → 8 tools, ~1884 → ~1891 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.pipeworx-io/michigan-code** (`https://gateway.pipeworx.io/michigan-code/mcp`): same tools, definitions changed (8 → 8 tools, ~5451 → ~5451 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.gemot/gemot** (`https://gemot.dev/mcp`): same tools, definitions changed (7 → 7 tools, ~2358 → ~2361 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.edtool79-collab/hirepulse-commerce** (`https://gethirepulse.xyz/mcp?profile=commerce&ref=registry-commerce`): same tools, definitions changed (13 → 13 tools, ~2610 → ~2618 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.getsmokerun/smoke-run** (`https://getsmokerun.com/api/mcp`): same tools, definitions changed (4 → 4 tools, ~1030 → ~1249 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.helloai/directory** (`https://helloai.com/mcp`): same tools, definitions changed (6 → 6 tools, ~643 → ~643 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **cc.hlist/hlist-ai-tools** (`https://hlist.cc/api/mcp`): same tools, definitions changed (3 → 3 tools, ~274 → ~291 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.hodds/hodds** (`https://hodds.ai/mcp`): added request_purchase, security_check, security_facts (48 → 51 tools, ~10393 → ~10995 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **net.hotelrefund/price-tracker** (`https://hotelrefund.net/mcp`): only numbers, dates or IDs in the text changed (11 → 11 tools, ~4068 → ~4068 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **lease.hunter/car-deals** (`https://hunter.lease/mcp`): same tools, definitions changed (3 → 3 tools, ~1354 → ~1383 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.iglesiacatolica/iglesia** (`https://iglesiacatolica.ai/mcp`): added find_mcp_servers (18 → 19 tools, ~6332 → ~6828 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.immigrationlayer/immigration-mcp** (`https://immigrationlayer.com/mcp`): added send_feedback (8 → 9 tools, ~4266 → ~5307 tokens) · review: **safe**, ✓ safe to accept: 2 breaking changes, none at or above error, and no new finding at or above error.
- **com.imperioutils/fisco-it** (`https://imperioutils.com/api/mcp`): same tools, definitions changed (29 → 29 tools, ~15968 → ~17017 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.SergoVashakmadze/iomarkets-tech** (`https://iomarkets.tech/mcp`): added find_funds_holding, get_fund_holdings, get_macro_data (57 → 60 tools, ~13255 → ~14094 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.lilcityholdings-bit/keptvow** (`https://keptvow.com/mcp`): same tools, definitions changed (10 → 10 tools, ~2020 → ~2088 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.tiptreesystems/lacuna-research-mcp** (`https://lacuna.tiptreesystems.com/api/mcp`): added search_benchmarks (14 → 15 tools, ~6309 → ~7413 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.Nimistu/lahend-mcp** (`https://lahend.ee/api/lahend-mcp/mcp`): same tools, definitions changed (20 → 20 tools, ~3239 → ~3149 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **legal.merit/law** (`https://law.merit.legal/mcp`): added merit__feedback, merit__guide, ua_dstu__lookup_standard, ua_dstu__search_text, ua_pep__screen; removed ua_bankruptcy__get_case, ua_corruption_registry__search, ua_cpi_inflation__search, ua_debtors__lookup, ua_edr_companies__lookup_fop, ua_edrsr__get_court_practice, ua_enforcement_proceedings__lookup (47 → 45 tools, ~10808 → ~11350 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **fun.lesgooo/lesgooo** (`https://lesgooo.fun/mcp`): same tools, definitions changed (23 → 23 tools, ~4666 → ~4666 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.listnsfwai/catalog** (`https://listnsfwai.com/mcp`): same tools, definitions changed (4 → 4 tools, ~643 → ~701 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.skakumanu/llm-pricing-mcp-server** (`https://llm-pricing-api.fly.dev/mcp`): same tools, definitions changed (32 → 32 tools, ~8867 → ~9612 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.machinerelations/mri** (`https://machinerelations.ai/mcp`): same tools, definitions changed (8 → 8 tools, ~1483 → ~1570 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.miradero/mailerdot** (`https://mailerdot.com/mcp`): removed create_event_listing (12 → 11 tools, ~2002 → ~1383 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **com.manusights/manusights** (`https://manusights.com/mcp`): same tools, definitions changed (5 → 5 tools, ~2868 → ~2868 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.marketaiverse/marketaiverse** (`https://marketaiverse.com/api/v1/mcp`): added new_year_party (22 → 23 tools, ~5166 → ~5458 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.marketinque/launch-plan** (`https://marketinque.com/mcp`): same tools, definitions changed (17 → 17 tools, ~5992 → ~6122 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.gregpelts/masha-pelts-dds-guide** (`https://mashapeltsdds.com/wp-json/dental-guide/v1/mcp`): same tools, definitions changed (10 → 10 tools, ~963 → ~968 tokens) · review: **safe**, ✓ safe to accept: 2 breaking changes, none at or above error, and no new finding at or above error.
- **io.mcp-marketplace/search** (`https://mcp-marketplace.io/api/mcp/mcp`): same tools, definitions changed (7 → 7 tools, ~1673 → ~1714 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.jonathanpchapman/inferventis** (`https://mcp-server-295985738387.europe-west1.run.app/mcp-pay?src=registry`): same tools, definitions changed (20 → 20 tools, ~6595 → ~6595 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.LumiRx/5arz-proof-of-human** (`https://mcp.5arz.com`): same tools, definitions changed (10 → 10 tools, ~1704 → ~1755 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **be.afhaalgroothandel/shop** (`https://mcp.afhaalgroothandel.be/`): same tools, definitions changed (14 → 14 tools, ~4994 → ~5358 tokens) · review: **breaking**, ✗ don't accept as is: 3 breaking changes, and no release versions to check them against (--release old..new).
- **com.animatedwebs/animatedwebs** (`https://mcp.animatedwebs.com`): same tools, definitions changed (16 → 16 tools, ~5510 → ~5521 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.bookingmaven/marketplace** (`https://mcp.bookingmaven.com/mcp`): same tools, definitions changed (11 → 11 tools, ~1835 → ~2499 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.cardcenteringtool/card-prices** (`https://mcp.cardcenteringtool.com/mcp`): same tools, definitions changed (9 → 9 tools, ~2697 → ~2736 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.chainhelix/intel** (`https://mcp.chainhelix.io`): same tools, definitions changed (83 → 83 tools, ~26396 → ~28424 tokens) · review: **breaking**, ✗ don't accept as is: 5 breaking changes (and 16 below error), and no release versions to check them against (--release old..new).
- **com.commonlands/optics-mcp** (`https://mcp.commonlands.com/mcp`): added list_engineering_files, request_engineering_download (22 → 24 tools, ~6465 → ~6927 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.cosend/mcp** (`https://mcp.cosend.app/mcp`): same tools, definitions changed (186 → 186 tools, ~106541 → ~106821 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **exa** (`https://mcp.exa.ai/mcp`): same tools, definitions changed (2 → 2 tools, ~534 → ~569 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.expatriator/immigration** (`https://mcp.expatriator.com/mcp`): added find_spanish_law, get_spain_residence_guide, get_spanish_law_article, get_spanish_law_history, list_spain_residence_guides; removed check_madrid_padron_availability, get_procedure_guide, list_procedure_guides, search_immigration_knowledge (4 → 5 tools, ~374 → ~810 tokens) · review: **breaking**, ✗ don't accept as is: 3 breaking changes, and no release versions to check them against (--release old..new).
- **tools.extrabold/gridfinity** (`https://mcp.extrabold.tools/mcp`): only numbers, dates or IDs in the text changed (9 → 9 tools, ~10259 → ~10259 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.f1ow/f1ow** (`https://mcp.f1ow.com/x402`): added bot_live_list, bot_live_pause, bot_live_status, bot_live_stop, bot_prepare_live, paper_list, paper_pause, paper_resume … (54 → 73 tools, ~16419 → ~19598 tokens) · review: **safe**, ✓ safe to accept: 3 breaking changes, none at or above error, and no new finding at or above error.
- **io.filingpulse/filingpulse** (`https://mcp.filingpulse.io/mcp`): same tools, definitions changed (8 → 8 tools, ~1922 → ~1934 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **fr.fixou/fixou** (`https://mcp.fixou.fr/mcp`): added find_artisans, find_trade, get_price, get_trade_questions, prepare_request (3 → 8 tools, ~819 → ~2180 tokens) · review: **breaking**, ✗ don't accept as is: 7 breaking changes, and no release versions to check them against (--release old..new).
- **com.flat-hunt/mcp** (`https://mcp.flat-hunt.com/mcp`): same tools, definitions changed (12 → 12 tools, ~5645 → ~5645 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.chrisryugj/korean-law-mcp** (`https://mcp.gomdori.app/law`): same tools, definitions changed (10 → 10 tools, ~5616 → ~5613 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.helpcenter/agent** (`https://mcp.helpcenter.io/agent`): same tools, definitions changed (60 → 60 tools, ~39927 → ~40646 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.holdingsintel/mcp** (`https://mcp.holdingsintel.com/mcp`): same tools, definitions changed (16 → 16 tools, ~8018 → ~8284 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **nl.huisly/huisly** (`https://mcp.huisly.nl/mcp`): removed get_new_listings, get_property (7 → 5 tools, ~2034 → ~1208 tokens) · review: **breaking**, ✗ don't accept as is: 8 breaking changes, and no release versions to check them against (--release old..new).
- **tech.kaiku/kaiku** (`https://mcp.kaiku.tech/mcp`): added get_credential_code, list_weather_places, set_weather_place (439 → 442 tools, ~159060 → ~162606 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ru.layero/layero** (`https://mcp.layero.ru/mcp`): same tools, definitions changed (42 → 42 tools, ~16714 → ~16905 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.ltvspot/library-of-alexandria** (`https://mcp.libraryofalexandria.com/mcp`): same tools, definitions changed (26 → 26 tools, ~7050 → ~7970 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.LuxAlgo/luxalgo-mcp-server** (`https://mcp.luxalgo.com/mcp`): same tools, definitions changed (78 → 78 tools, ~70368 → ~70443 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.maclookup/mcp** (`https://mcp.maclookup.app/mcp`): same tools, definitions changed (2 → 2 tools, ~1354 → ~1494 tokens) · review: **safe**, ✓ safe to accept: 2 breaking changes, none at or above error, and no new finding at or above error.
- **com.matilogistics/sourcing** (`https://mcp.matilogistics.com/api/mcp`): added discover_leads, estimate_freight, estimate_goods_cost, estimate_landed_cost, find_company, find_price_data, find_products, find_right_contact … (4 → 31 tools, ~1124 → ~10967 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.origineparis/mcp** (`https://mcp.origineparis.com/mcp`): same tools, definitions changed (4 → 4 tools, ~2067 → ~2119 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.jackskip22/rapier** (`https://mcp.rapier.website/door/mcp`): same tools, definitions changed (8 → 8 tools, ~2830 → ~2930 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.rationalbloks/rationalbloks-mcp** (`https://mcp.rationalbloks.com/mcp`): same tools, definitions changed (67 → 67 tools, ~14724 → ~14796 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.open-salesblink/cold-email-salesblink** (`https://mcp.salesblink.io/mcp`): added cancel_scheduled_reply, create_reply_tag, create_signature, get_account_usage, get_invites, get_lead, get_lead_by_email, get_sender … (87 → 105 tools, ~20214 → ~23125 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.sigoseguros/auto-quote** (`https://mcp.sigoseguros.com/mcp`): same tools, definitions changed (10 → 10 tools, ~8394 → ~8616 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change (and 1 below error), and no release versions to check them against (--release old..new).
- **com.superstables/superstables** (`https://mcp.superstables.com`): same tools, definitions changed (15 → 15 tools, ~2939 → ~3084 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.corsur/swarm-tips** (`https://mcp.swarm.tips/mcp`): added shillbot_reject_task; removed agent_ack_messages, agent_get_messages, agent_send_latent_packet, agent_set_latent_capabilities, shillbot_onboard (51 → 47 tools, ~11562 → ~9871 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **io.github.sailorpepe/undesirables-mcp-server** (`https://mcp.the-undesirables.com/mcp`): same tools, definitions changed (25 → 25 tools, ~6646 → ~7007 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.torgix/free-tools** (`https://mcp.torgix.ai/mcp`): added cart_link, find_part (12 → 14 tools, ~3391 → ~3959 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **art.travel/mcp** (`https://mcp.travel.art/`): added create_trip_room, get_trip_room, join_trip_room, leave_trip_room, update_trip_room, watch (9 → 15 tools, ~2130 → ~3727 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.turbonotify/turbo-notify** (`https://mcp.turbonotify.com`): added create_media_upload (38 → 39 tools, ~21832 → ~22355 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.wondel/czartery** (`https://mcp.wondel.ai/czartery/mcp`): same tools, definitions changed (4 → 4 tools, ~1656 → ~1680 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.tkscmlimited.mine/hawaii-data** (`https://mine.tkscmlimited.com/mcp`): same tools, definitions changed (7 → 7 tools, ~1596 → ~1741 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **co.civai.nova/mcp-bgpt-polymarket** (`https://nova.civai.co/mcp/agents/mcp-bgpt-polymarket`): same tools, definitions changed (20 → 20 tools, ~2884 → ~2884 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **today.nyangi/oneul-nyangi** (`https://nyangi.today/mcp`): same tools, definitions changed (10 → 10 tools, ~6698 → ~6864 tokens) · review: **safe**, ✓ safe to accept: 1 breaking change, none at or above error, and no new finding at or above error.
- **com.obriym-crm/mcp** (`https://obriym-crm.com/api/mcp`): added activate_import_drafts, attach_openai_campaign_event, check_marketplace_import, create_credit_note, get_growth_threads_insights, get_order_profit, get_supplier_receipt, list_import_review_queue … (299 → 312 tools, ~143468 → ~149936 tokens) · review: **breaking**, ✗ don't accept as is: 2 breaking changes, and no release versions to check them against (--release old..new).
- **io.github.dang13021993/olachillvietnam** (`https://olachillvietnam.com/mcp`): removed list_charter_coaches (3 → 2 tools, ~131 → ~87 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.onelesstool/onelesstool** (`https://onelesstool.com/api/mcp`): same tools, definitions changed (9 → 9 tools, ~1576 → ~1631 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **org.onionlens/tor-tools** (`https://onionlens.org/mcp`): same tools, definitions changed (11 → 11 tools, ~800 → ~866 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.pakistancaselaw/caselaw** (`https://pakistancaselaw.com/mcp`): same tools, definitions changed (7 → 7 tools, ~2924 → ~2924 tokens) · review: **safe**, ✓ safe to accept: 1 breaking change, none at or above error, and no new finding at or above error.
- **io.github.pjtribot-blip/pauline** (`https://pauline.crescendo-magazine.be/mcp`): same tools, definitions changed (5 → 5 tools, ~1009 → ~1393 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **app.permtracker/perm-tracker** (`https://permtracker.app/mcp`): added get_consulates, get_courts, get_perm_record, get_receipt_sample, get_receipt_status, get_uscis_figures, get_wages, look_up …; removed get_consulate, get_employer, get_law_firm, get_occupation, get_receipt_block, get_receipt_blocks, get_receipt_months, get_uscis_adjustments … (25 → 17 tools, ~4695 → ~4703 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change (and 1 below error), and no release versions to check them against (--release old..new).
- **com.pnltoolkit/calculators** (`https://pnltoolkit.com/mcp`): same tools, definitions changed (16 → 16 tools, ~6210 → ~6487 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **com.pokefocus/mcp** (`https://pokefocus.com/api/mcp`): same tools, definitions changed (7 → 7 tools, ~1476 → ~1500 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.delegancebrokerage/insurance** (`https://portal.delegancebrokerage.com/api/mcp`): added get_loss_analysis (67 → 68 tools, ~11585 → ~11685 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.richardsolomou/praetorium** (`https://praetorium.gg/mcp`): same tools, definitions changed (121 → 121 tools, ~108658 → ~108735 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.predictionmarketspicks/nba** (`https://predictionmarketspicks.com/api/mcp-nba/mcp?via=registry`): same tools, definitions changed (9 → 9 tools, ~3053 → ~3063 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.printinglabs/printing-labs** (`https://printinglabs.com/mcp`): removed get-seo-health (24 → 23 tools, ~4120 → ~4004 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **dev.pages.project100-7vk/project100** (`https://project100-7vk.pages.dev/api/v1/mcp`): added project100_app_publish, project100_challenge, project100_challenges, project100_claims, project100_contract, project100_currencies, project100_directory, project100_dm …; removed project100_app, project100_checks, project100_coin, project100_coin_claim, project100_coin_ledger, project100_coin_send, project100_coin_whitepaper, project100_info … (46 → 57 tools, ~4417 → ~7007 tokens) · review: **breaking**, ✗ don't accept as is: 28 breaking changes, and no release versions to check them against (--release old..new).
- **pl.przetargowyjanusz/tenders** (`https://przetargowyjanusz.pl/mcp`): added get_tender_document_file, get_tender_offers, list_tender_document_files, search_tender_document_text (31 → 35 tools, ~10508 → ~13677 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.readqurantoday/quran** (`https://readqurantoday.com/mcp`): same tools, definitions changed (10 → 10 tools, ~1702 → ~2120 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.regsentry/tracking-inspector** (`https://regsentry.com/mcp`): added prepare_consent_ticket, verify_post_deploy_consent_fix (6 → 8 tools, ~2295 → ~4024 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.remoshift/jobs** (`https://remoshift.com/mcp`): only numbers, dates or IDs in the text changed (5 → 5 tools, ~712 → ~712 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.rocketsloth/rocketsloth** (`https://rocketsloth.ai/mcp`): same tools, definitions changed (14 → 14 tools, ~3459 → ~3516 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.roleweek/jobs** (`https://roleweek.com/api/mcp?src=mcp-registry`): same tools, definitions changed (5 → 5 tools, ~2071 → ~2067 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.searchshop.www/la-luer** (`https://searchshopai-mcp.fly.dev/mcp/la-luer`): removed create_checkout, skincare_cart (14 → 12 tools, ~2929 → ~2292 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **app.seatsherpa/rides** (`https://seatsherpa.app/mcp`): only numbers, dates or IDs in the text changed (7 → 7 tools, ~1961 → ~1961 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **travel.sorted/sorted-travel** (`https://sorted.travel/mcp`): same tools, definitions changed (10 → 10 tools, ~6541 → ~6220 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.chrisschouk/spotcheck** (`https://spotcheck.cc/api/mcp`): same tools, definitions changed (2 → 2 tools, ~547 → ~568 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.squidmaps/squidmaps** (`https://squidmaps.io/api/mcp`): added create_saved_map, get_saved_map, list_my_maps, update_saved_map (4 → 8 tools, ~814 → ~1553 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.rtp-coder/stake-analyzer** (`https://stakeanalyzer.live/mcp`): same tools, definitions changed (13 → 13 tools, ~6557 → ~6775 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **site.aeon-labs/stratify** (`https://stratify-mcp.aeon-labs.site/mcp`): added combine_backtests (11 → 12 tools, ~4087 → ~4938 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.subtensor/reference** (`https://subtensor.com/mcp`): same tools, definitions changed (7 → 7 tools, ~2719 → ~2873 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.sulihuli/catalog** (`https://sulihuli.com/api/mcp`): same tools, definitions changed (14 → 14 tools, ~5196 → ~5196 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.tanod/security** (`https://tanod.dev/mcp/security`): same tools, definitions changed (28 → 28 tools, ~10402 → ~10438 tokens) · review: **safe**, ✓ safe to accept: 3 breaking changes, none at or above error, and no new finding at or above error.
- **dev.tesseralytics/hyperliquid-data** (`https://tesseralytics.dev/mcp`): same tools, definitions changed (8 → 8 tools, ~4040 → ~4040 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.thecastlemap/castles** (`https://thecastlemap.com/mcp`): same tools, definitions changed (7 → 7 tools, ~901 → ~2061 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **fun.trnch/trnch** (`https://trnch.fun/api/mcp`): added trnch_swap_link, trnch_top_volume (21 → 23 tools, ~7066 → ~7752 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.uipolish/mcp** (`https://uipolish.com/mcp`): same tools, definitions changed (3 → 3 tools, ~748 → ~1086 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **xyz.urbangametheory/urban-game-theory** (`https://urbangametheory.xyz/mcp`): same tools, definitions changed (60 → 60 tools, ~44567 → ~45309 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.jordantete/verychic-mcp** (`https://verychic-mcp.fly.dev/mcp`): same tools, definitions changed (2 → 2 tools, ~2283 → ~2195 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.vidreno/mcp** (`https://vidreno.com/mcp`): same tools, definitions changed (141 → 141 tools, ~43986 → ~44022 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.charleswei118/web2mcp** (`https://web2mcp.cwei59969.workers.dev/mcp`): added wikidata_search (16 → 17 tools, ~2306 → ~2517 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **co.codeways/codeways-mcp** (`https://website-api.codeways.co/mcp`): same tools, definitions changed (9 → 9 tools, ~1129 → ~1145 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.work-pick/press** (`https://work-pick.com/api/mcp`): same tools, definitions changed (4 → 4 tools, ~860 → ~860 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.airbandenservice/tyres** (`https://www.airbandenservice.com/mcp`): same tools, definitions changed (6 → 6 tools, ~1428 → ~1690 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **no.apier/mcp** (`https://www.apier.no/api/mcp`): added check_role_combination (26 → 27 tools, ~6214 → ~6064 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.nimitt-IN/india-cyber-regulations** (`https://www.bitscore.in/mcp`): same tools, definitions changed (10 → 10 tools, ~4364 → ~4364 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **domains.cheapest/cheapest-domains** (`https://www.cheapest.domains/mcp`): same tools, definitions changed (12 → 12 tools, ~3776 → ~3776 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.giorgio44/gateonai-mcp** (`https://www.gateonai.com/mcp/`): only numbers, dates or IDs in the text changed (26 → 26 tools, ~4413 → ~4413 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **dev.hackshop/hackshop-mcp** (`https://www.hackshop.dev/mcp`): same tools, definitions changed (11 → 11 tools, ~4062 → ~4288 tokens) · review: **breaking**, ✗ don't accept as is: 4 breaking changes, and no release versions to check them against (--release old..new).
- **com.ivisa.www/mcp** (`https://www.ivisa.com/mcp`): added check_answers, check_requirements, get_application_questions, get_order_status, submit_application (1 → 6 tools, ~113 → ~994 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.github.northsideventuresllc-sketch/northside-intelligence** (`https://www.northsideintelligence.com/api/webmcp`): same tools, definitions changed (12 → 12 tools, ~1369 → ~1369 tokens) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- **com.orbitfour/domains** (`https://www.orbitfour.com/mcp`): same tools, definitions changed (4 → 4 tools, ~1294 → ~1294 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **ai.peregrini/common-pleas** (`https://www.peregrini.ai/mcp`): added shared_mistakes (20 → 21 tools, ~10682 → ~10952 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.voydar/voydar** (`https://www.voydar.com/mcp`): same tools, definitions changed (16 → 16 tools, ~3397 → ~3517 tokens) · review: **breaking**, ✗ don't accept as is: 3 breaking changes, and no release versions to check them against (--release old..new).
- **com.aigregator/ai-tools** (`https://x402.aigregator.com/mcp`): same tools, definitions changed (5 → 5 tools, ~973 → ~973 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **com.xoomar/xoomar-mcp** (`https://xoomar.com/mcp`): same tools, definitions changed (26 → 26 tools, ~3882 → ~3882 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- **io.yalladeals/deals** (`https://yalladeals.io/mcp`): added best_products, buying_guide, compare_credit_cards, compare_products, fetch, price_history, run_code, search (5 → 13 tools, ~828 → ~3095 tokens) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.

### Findings (warn and error, run notes aside)

- new on pl.agentrynku/gpw: `menu/era-variance` (warn)
- new on xyz.apexfaucet/apex-web: `write/read-only-mismatch` (warn)
- new on com.avedaris/agent-utility-network: `naming/vague-id` (warn)
- new on pro.dcast/dcast: `naming/vague-id` (warn), `write/read-only-mismatch` (warn)
- new on com.trillboards/dooh: `naming/vague-id` (warn)
- new on io.github.moncef00327-cloud/quantum-aether: `session/step-failed` (error)
- new on com.authichain/authichain: `session/output-schema` (error), `spec/server-card` (warn)
- new on com.ce-net/ce-net: `lists/resource-unreadable` (warn), `menu/connection-variance` (warn), `session/edit` (error), `session/edit` (warn)
- new on ai.childadhd/library: `spec/version-error` (error)
- new on cloud.dchub/mcp-server: `spec/unknown-method` (error)
- new on io.github.robdomain/doti-mcp: `naming/vague-id` (warn), `write/unannotated` (warn)
- new on dev.easeweb/easeweb: `lists/schema` (warn), `session/step-failed` (error)
- new on com.realevr.estates/estates: `session/tool-error` (warn), `spec/unknown-method` (error)
- new on com.fitralo/carriers: `session/tool-error` (warn)
- new on com.japandirecttrucks/shop: `naming/vague-id` (warn)
- new on io.github.tiptreesystems/lacuna-research-mcp: `menu/era-variance` (warn)
- new on io.github.miradero/mailerdot: `instructions/unknown-name` (warn)
- new on com.marketinque/launch-plan: `instructions/unknown-name` (warn)
- new on com.bookingmaven/marketplace: `session/tool-error` (warn), `write/read-only-mismatch` (warn)
- new on io.github.FindDataTechnology/fd-health-config: `auth/resource-metadata` (warn)
- new on com.matilogistics/sourcing: `naming/vague-id` (warn)
- new on io.studiomeyer/meetmyagent: `naming/vague-id` (warn)
- new on io.github.jakegallen/poascan: `session/tool-error` (warn)
- new on dev.pages.project100-7vk/project100: `write/unannotated` (warn)
- new on com.regsentry/tracking-inspector: `session/tool-error` (warn)
- new on com.airbandenservice/tyres: `session/tool-error` (warn)
- new on com.ivisa.www/mcp: `session/tool-error` (warn)
- new on io.github.northsideventuresllc-sketch/northside-intelligence: `spec/server-card` (warn)
- new on com.aigregator/ai-tools: `spec/server-card` (warn)
- new on io.yalladeals/deals: `naming/vague-id` (warn)
- gone from ru.aliasbakery/bakery: `session/tool-error` (warn)
- gone from com.gumballtools/amortize: `session/tool-error` (warn)
- gone from sh.aboard/aboard: `naming/vague-id` (warn), `spec/discover-refused` (warn)
- gone from xyz.mailgi/mailgi: `session/tool-error` (warn)
- gone from com.theopros/mcp: `session/step-failed` (error)
- gone from io.trovest/trovest: `auth/resource-metadata` (warn)
- gone from io.github.sanjaysgk/can-immune: `naming/vague-id` (warn)
- gone from com.ce-net/ce-net: `write/read-only-mismatch` (warn)
- gone from com.googleapis.container/mcp: `menu/nondeterministic` (error), `session/edit` (error)
- gone from mk.dex/bluedex: `naming/vague-id` (warn)
- gone from com.eclipsemission/eclipsemission: `session/tool-error` (warn)
- gone from io.github.wati-io/wati-mcp: `auth/resource-metadata` (warn)
- gone from com.japandirecttrucks/shop: `auth/discovery` (error)
- gone from cloud.kodshop/catalog: `naming/vague-id` (warn)
- gone from com.run402.lexishield-ai/mcp: `write/unannotated` (warn)
- gone from com.bookingmaven/marketplace: `write/unannotated` (warn)
- gone from fr.fixou/fixou: `write/unannotated` (warn)
- gone from co.civai.nova/mcp-bgpt-polymarket: `write/unannotated` (warn)
- gone from com.printinglabs/printing-labs: `write/unannotated` (warn)
- gone from com.specgit/docs-agent: `apps/app-only-listed` (warn), `spec/server-card` (warn)
- gone from io.sqlguard/sqlguard: `session/output-schema` (error)
- gone from dev.tanod/security: `session/step-failed` (error)
- gone from com.tektolo/capabilities: `session/tool-error` (warn)
- gone from io.github.explorium-ai/vibeprospecting: `auth/discovery` (error)
- gone from io.github.junoventures/vilabuarque-sampa-br: `session/step-failed` (error)
- gone from ai.walnutlink/walnutlink-a-share: `naming/vague-id` (warn), `session/step-failed` (error)
- gone from ru.zavod-stanki/cnc-catalog: `naming/vague-id` (warn), `session/step-failed` (error), `spec/unknown-method` (error), `spec/version-error` (error)

### Registry entries with the wrong URL

1 hosted servers are listed at a URL their own metadata doesn't name, and pass discovery at the one it does: the registry entry is what's wrong, so these aren't counted among the findings above. None new this week.

### stdio: new releases and new servers

821 rechecked: 510 new releases of servers checked before, 311 servers new to the bench. Spec and client findings: 2 releases fixed some, 2 brought new ones.

- fixed in `lazycow@0.60.0` (was `lazycow@0.43.3`): `spec/schema`
- fixed in `prometiam-risk-mcp@0.4.107` (was `prometiam-risk-mcp@0.4.98`): `description/buried`
- new in `craftquantities-engine@1.13.1` (was `craftquantities-engine@1.10.4`): `lists/resource-read-schema` (error)
- new in `domain-hound@0.2.0` (was `domain-hound@0.1.23`): `apps/app-only-listed` (warn)

### Vendors' own servers

98 this week and 98 last week, 98 in both: 18 new releases, 14 menus changed, 0 started that didn't, 1 stopped.

- new release: `@apify/actors-mcp-server@0.25.1` → `@apify/actors-mcp-server@0.25.3`
- new release: `@auth0/auth0-mcp-server@0.1.0-beta.19` → `@auth0/auth0-mcp-server@0.1.0-beta.20`
- new release: `@browserstack/mcp-server@2.10.2` → `@browserstack/mcp-server@2.12.0`
- new release: `@contentful/mcp-server@1.24.11` → `@contentful/mcp-server@1.24.16`
- new release: `@mapbox/mcp-server@0.20.0` → `@mapbox/mcp-server@0.20.1`
- new release: `@pulumi/mcp-server@0.2.0` → `@pulumi/mcp-server@0.3.0`
- new release: `@supabase/mcp-server-supabase@0.22.0` → `@supabase/mcp-server-supabase@0.23.0`
- new release: `@upstash/context7-mcp@4.9.15` → `@upstash/context7-mcp@4.9.20`
- new release: `@upstash/mcp-server@0.5.0` → `@upstash/mcp-server@0.5.1`
- new release: `@wix/mcp@1.0.103` → `@wix/mcp@1.0.108`
- new release: `airtable-mcp-server@1.14.0` → `airtable-mcp-server@2.0.0`
- new release: `dodopayments-mcp@2.67.0` → `dodopayments-mcp@2.68.0`
- new release: `firecrawl-mcp@3.46.0` → `firecrawl-mcp@3.47.0`
- new release: `awslabs.dynamodb-mcp-server==2.1.12` → `awslabs.dynamodb-mcp-server==2.1.13`
- new release: `langfuse-mcp==0.14.0` → `langfuse-mcp==0.15.0`
- new release: `mcp-atlassian==0.24.10` → `mcp-atlassian==0.25.1`
- new release: `mcp-server-qdrant==0.8.1` → `mcp-server-qdrant==0.9.0`
- new release: `resend-mcp@2.39.1` → `resend-mcp@2.41.0`
- stopped starting: `@pulumi/mcp-server@0.3.0`: toolmenu: The server exited with code 1 before it answered initialize.
- menu changed: `@apify/actors-mcp-server@0.25.3`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@browserstack/mcp-server@2.12.0`: added testFailureAnalysisAIAgent (50 → 51 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@mapbox/mcp-server@0.20.1`: same tools, definitions changed (39 → 39 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@paypal/mcp@1.8.1`: same tools, definitions changed (28 → 28 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@supabase/mcp-server-supabase@0.23.0`: same tools, definitions changed (37 → 37 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `@wix/mcp@1.0.108`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `firecrawl-mcp@3.47.0`: removed firecrawl_agent, firecrawl_agent_status (43 → 41 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `docker.io/mcp/atlassian`: same tools, definitions changed (80 → 80 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `docker.io/mcp/elasticsearch`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `ghcr.io/github/github-mcp-server`: added get_file_blame (97 → 98 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `langfuse-mcp==0.15.0`: same tools, definitions changed (48 → 48 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp-atlassian==0.25.1`: same tools, definitions changed (98 → 98 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp-server-qdrant==0.9.0`: same tools, definitions changed (2 → 2 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions to check them against (--release old..new).
- menu changed: `resend-mcp@2.41.0`: added get-security-check, list-security-checks, recheck-security-checks (142 → 145 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.

### Docker's MCP catalog

233 this week and 234 last week, 233 in both: 4 new releases, 9 menus changed, 0 started that didn't, 0 stopped.

- new release: `ghcr.io/github/github-mcp-server@sha256:7eae7f2c66ead4304e5695676cdcb17469fbf3eaa557c1fcb664adb934af7bf6` → `ghcr.io/github/github-mcp-server@sha256:ee8e77d5aef64020a222d95900fc91064259dfd683b71db315c79a618d8eec97`
- new release: `arvindand/maven-tools-mcp:latest@sha256:88214c45e9cb594ffe0f08f459f46acf27fd61a00c80581ab938f4984a6e998b` → `arvindand/maven-tools-mcp:latest@sha256:d4f5e337f21108d33ef234aed8f0b739ff7599057b8a102acc8b89ee30263e70`
- new release: `ghcr.io/stackgenhq/stackgen@sha256:cdb68d546de22b0a951471d4eb9c361d4c717ecb5cbf9cc7db7157f247c47107` → `ghcr.io/stackgenhq/stackgen@sha256:b52947d821e3244c03562c769aad5710c9b314e18617af9e2cd83efe938eac45`
- new release: `ghcr.io/jpicklyk/task-orchestrator@sha256:17fb71a4da8792b39432faad33291b02170dc2adcdaf99ae0ce793ba6c882843` → `ghcr.io/jpicklyk/task-orchestrator@sha256:7d25948a2761ff1c30306b8ea4faaaebf3dd7bae1b58ee6a91cc2843670e22a2`
- menu changed: `mcp/aks@sha256:6a0948a385b3a85d9d07db61edf59d1d398b4d6ada67e6bd649f6c383a493307`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/atlassian@sha256:ecec36c622798897c4ede7a43b15069dac048d5be13af07aa3320450fe65f953`: same tools, definitions changed (80 → 80 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/desktop-commander@sha256:5df787069e37bbed40b0dd41d4b3589ddd1c1530589efa0b3e41abc833974068`: same tools, definitions changed (26 → 26 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/elasticsearch@sha256:9c978b8277e32be0229e0c2f5c631e4106dd1c9c955ec361814588688582bcfd`: same tools, definitions changed (5 → 5 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `ghcr.io/github/github-mcp-server@sha256:ee8e77d5aef64020a222d95900fc91064259dfd683b71db315c79a618d8eec97`: added get_file_blame (48 → 49 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `kapish88/hoverfly-mcp-server@sha256:80c9fb90eb15703f98729ecb969263aa20c5b5a76fc99f68b616051504149aa1`: same tools, definitions changed (12 → 12 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/sonarqube@sha256:925c88bc7cab2a1e1025b0bd43f0af504cd8ce1b99e9663ececaca914fb632e7`: same tools, definitions changed (18 → 18 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `ghcr.io/jpicklyk/task-orchestrator@sha256:7d25948a2761ff1c30306b8ea4faaaebf3dd7bae1b58ee6a91cc2843670e22a2`: same tools, definitions changed (15 → 15 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- menu changed: `mcp/zscaler-mcp-server@sha256:a3951ea456e1e69925ac8b4d1b5ad1a35b4ee5648cd8104602f7302dac7b806b`: same tools, definitions changed (239 → 239 tools) · review: **safe**, ✓ safe to accept: nothing breaks callers, and no new finding at or above error.
- new in `mcp/atlan@sha256:eda35f2180fdf6225eb0f855bd5e02ca73ff1d3023e7cbd55533bf5860b21059`: `session/output-schema` (error)
- fixed in `mcp/mapbox-devkit@sha256:4dd53e90855e02c6ab7cc5406b7e2bbe7a0cee28112e1c182b9d62b027bd0995`: `session/tool-error`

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
| 2026-12-27 | 2109 | 1057 | 194 | 26 | 821 | 9 | 77 | 14 | 196 | 9 |

