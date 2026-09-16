# Card status

77-row progress tracker (spec §4, §13 M5). `scripted?` = has a CardScript registered in
`packages/engine/src/cards/`; a blank cell means pure-stats, no script needed yet, or not
started. `tested?` = has `packages/engine/test/cards/<code>.test.ts` per spec §7.4.

| code | title | side | type | scripted? | tested? | notes |
|---|---|---|---|---|---|---|
| 30001 | René “Loup” Arcemont: Party Animal | runner | identity | yes | yes | only trashes made while accessing count (`trashed` events carry `whileAccessing`) |
| 30002 | Wildcat Strike | runner | event | yes | yes | real Corp choice via the new `choice` effect (spec §6.6) |
| 30003 | Carnivore | runner | hardware | yes | yes | access-time paid ability special-cased in phases/breach.ts; the Runner chooses the 2 grip cards ("carnivore-grip-cost" prompt); installing another console trashes this one (CR §10.1) |
| 30004 | Botulus | runner | program | yes | yes | hosting/cascade-trash implemented generically in state/zones.ts; break ability spends a virus counter, no strength gate |
| 30005 | Buzzsaw | runner | program | yes | yes |  |
| 30006 | Cleaver | runner | program | yes | yes |  |
| 30007 | Fermenter | runner | program | yes | yes | trash-cost ability counts its counters via `EffectContext.lastKnownCounters` |
| 30008 | Leech | runner | program | yes | yes |  |
| 30009 | Cookbook | runner | resource | yes | yes | "may" simplified to always (see RULES_QUESTIONS) |
| 30010 | Zahya Sadeghi: Versatile Smuggler | runner | identity | yes | yes | new RunState.accessCount + eventAccessCount context; "may" always happens, except a run with no accesses doesn't use up the once-per-turn |
| 30011 | Mutual Favor | runner | event | yes | yes | Runner picks the icebreaker, then install (paying its cost) or add to grip |
| 30012 | Tread Lightly | runner | event | yes | yes | runEffect + RunState.rezCostModifier wired into ice rez cost |
| 30013 | Docklands Pass | runner | hardware | yes | yes | special-cased in phases/breach.ts alongside Carnivore |
| 30014 | Pennyshaver | runner | hardware | yes | yes | +1mu added retroactively; installing another console trashes this one (CR §10.1) |
| 30015 | Carmen | runner | program | yes | yes |  |
| 30016 | Marjanah | runner | program | yes | yes |  |
| 30017 | Tranquilizer | runner | program | yes | yes |  |
| 30018 | Red Team | runner | resource | yes | yes | real choice among eligible centrals via runEffect("centralNotRunThisTurn") |
| 30019 | Tāo Salonga: Telepresence Magician | runner | identity | yes | yes | the Runner chooses both pieces of ice to swap (`chooseCards` with `chooseIceToSwapWith`), or declines |
| 30020 | Creative Commission | runner | event | yes | yes |  |
| 30021 | VRcation | runner | event | yes | yes |  |
| 30022 | DZMZ Optimizer | runner | hardware | yes | yes | cross-card install discount via new CardScript.providesInstallDiscount |
| 30023 | Pantograph | runner | hardware | yes | yes | real choice of which grip card to install via installFromGrip; the install cost is paid; installing another console trashes this one (CR §10.1) |
| 30024 | Conduit | runner | program | yes | yes | runEffect accessBonus:"selfVirusCounters" (dynamic, read at activation) |
| 30025 | Echelon | runner | program | yes | yes | breakerStrengthPerInstalledIcebreaker static |
| 30026 | Unity | runner | program | yes | yes | PumpAbility.strengthBoostPerInstalledIcebreaker (dynamic pump amount) |
| 30027 | Telework Contract | runner | resource | yes | yes |  |
| 30028 | Jailbreak | runner | event | yes | yes | RunState.onSuccessEffect resolves before the breach, per CR §11.4 Success ordering |
| 30029 | Overclock | runner | event | yes | yes | its 5 credits go on the run (`runEffect.runCredits` → `RunState.runCredits`); Runner costs during that run spend them before the pool, and whatever is left is lost when it ends |
| 30030 | Sure Gamble | runner | event | yes | yes |  |
| 30031 | T400 Memory Diamond | runner | hardware | yes | yes |  |
| 30032 | Mayfly | runner | program | yes | yes | AI breaker (no subtype filter); trashed when a run it used its break ability in ends |
| 30033 | Smartware Distributor | runner | resource | yes | yes |  |
| 30034 | Verbal Plasticity | runner | resource | yes | yes |  |
| 30035 | Haas-Bioroid: Precision Design | corp | identity | yes | yes | hand-size static; the Corp chooses the Archives card to add to HQ, or declines |
| 30036 | Luminal Transubstantiation | corp | agenda | yes | yes | static-effects layer built (M6 follow-up): scoring lock via CorpState.cannotScoreThisTurn |
| 30037 | Nico Campaign | corp | asset | yes | yes |  |
| 30038 | Ansel 1.0 | corp | ice | yes | yes | new BreakAbility.selfBreak (Bioroid click-cost self-break); the Corp chooses the Runner card to trash, and later subroutines still resolve; "may install" lets the Corp pick an agenda/asset/upgrade/ice from HQ or Archives (`hqOrArchives` pool, `install` action), then a legal destination it can pay for; an agenda or asset replaces the one in that remote, and installing ice where there's ice, the Corp may trash that ice first, like the install action (see RULES_QUESTIONS) |
| 30039 | Brân 1.0 | corp | ice | yes | yes | Bioroid self-break; "may install" lets the Corp pick ice from HQ or Archives, installed free directly inward of Brân (`installIceInwardOfSelf`); a run at Brân keeps its place and meets the new ice next |
| 30040 | Seamless Launch | corp | operation | yes | yes | the Corp chooses the card to advance |
| 30041 | Sprint | corp | operation | yes | yes | the Corp chooses the 2 HQ cards to shuffle back |
| 30042 | Manegarm Skunkworks | corp | upgrade | yes | yes | fires on `approached-server`, after the server's ice; rezzable in the approach-server window; unaffordable payment paths omitted |
| 30043 | Jinteki: Restoring Humanity | corp | identity | yes | yes |  |
| 30044 | Longevity Serum | corp | agenda | yes | yes | the Corp chooses any number of HQ cards to trash, then up to 3 Archives cards to shuffle into R&D |
| 30045 | Urtica Cipher | corp | asset | yes | yes | first scripted onAccess trap; only fires when accessed installed (`onAccessOnlyWhileInstalled`) |
| 30046 | Diviner | corp | ice | yes | yes | inspects the actually-trashed card via damage-trashed events |
| 30047 | Karunā | corp | ice | yes | yes | the Runner may jack out between the subroutines (subroutines resume after a choice) |
| 30048 | Hansei Review | corp | operation | yes | yes | the Corp chooses the HQ card (never Hansei Review itself), trashed facedown |
| 30049 | Neurospike | corp | operation | yes | yes |  |
| 30050 | Anoetic Void | corp | upgrade | yes | yes | fires on `approached-server`; asks only if the Corp can pay the credits and has the HQ cards, so never with Decline alone; the Corp chooses the 2 HQ cards, trashed facedown |
| 30051 | NBN: Reality Plus | corp | identity | yes | yes | the Corp chooses 2 credits or 2 cards |
| 30052 | Tomorrowʼs Headline | corp | agenda | yes | yes |  |
| 30053 | Spin Doctor | corp | asset | yes | yes | removeSelfFromGame ability cost (set-aside zone, distinct from trashSelf); the Corp chooses up to 2 Archives cards |
| 30054 | Funhouse | corp | ice | yes | yes | "approached" trigger + giveTagUnlessRunnerPays; genuine choice-vs-trigger disambiguation bug found and fixed here |
| 30055 | Ping | corp | ice | yes | yes | rez-tag trigger added; "during a run against this server" always true for ice rez in this engine |
| 30056 | Predictive Planogram | corp | operation | yes | yes | the Corp chooses credits or cards, or both while the Runner is tagged |
| 30057 | Public Trail | corp | operation | yes | yes | new RunnerState.madeSuccessfulRunLastTurn snapshot, taken at corp-turn-begin |
| 30058 | AMAZE Amusements | corp | upgrade | yes | yes | "Persistent" modeled via `persistsIfTrashed` + `RunState.persistentTriggers` (see RULES_QUESTIONS) |
| 30059 | Weyland Consortium: Built to Last | corp | identity | yes | yes |  |
| 30060 | Above the Law | corp | agenda | yes | yes | the Corp chooses the resource to trash, or declines |
| 30061 | Clearinghouse | corp | asset | yes | yes | trashes itself first (the cost), then deals damage from its last known counters, so a flatline still trashes it; the prompt names the damage (`{advancement}` in a `choice`'s text) |
| 30062 | Ballista | corp | ice | yes | yes | real Corp choice via the new `choice` effect; trashing then asks which program |
| 30063 | Pharos | corp | ice | yes | yes | strengthModifier static via new selfAdvancementCounterAtLeast condition |
| 30064 | Government Subsidy | corp | operation | yes | yes |  |
| 30065 | Retribution | corp | operation | yes | yes | playCondition (tagged); the Corp chooses the program or hardware |
| 30066 | Malapert Data Vault | corp | upgrade | yes | yes | "scored" event carries serverId; the Corp searches R&D and chooses the card (one option per distinct card), or declines |
| 30067 | Offworld Office | corp | agenda | yes | yes |  |
| 30068 | Orbital Superiority | corp | agenda | yes | yes |  |
| 30069 | Send a Message | corp | agenda | yes | yes | the Corp chooses the ice to rez, or declines (on a steal too) |
| 30070 | Superconducting Hub | corp | agenda | yes | yes | "may draw" simplified to always draw (see RULES_QUESTIONS); +2 max hand size applied permanently at score time, not as a true static |
| 30071 | Regolith Mining License | corp | asset | yes | yes |  |
| 30072 | Palisade | corp | ice | yes | yes | strengthModifier static via new selfProtectingRemote condition |
| 30073 | Tithe | corp | ice | yes | yes |  |
| 30074 | Whitespace | corp | ice | yes | yes |  |
| 30075 | Hedge Fund | corp | operation | yes | yes |  |
| 30076 | The Catalyst: Convention Breaker | runner | identity | n/a | n/a | no ability (tutorial identity), nothing to script |
| 30077 | The Syndicate: Profit over Principle | corp | identity | n/a | n/a | no ability (tutorial identity), nothing to script |
