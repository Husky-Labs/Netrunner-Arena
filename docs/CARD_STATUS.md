# Card status

77-row progress tracker (spec §4, §13 M5). `scripted?` = has a CardScript registered in
`packages/engine/src/cards/`; a blank cell means pure-stats, no script needed yet, or not
started. `tested?` = has `packages/engine/test/cards/<code>.test.ts` per spec §7.4.

| code | title | side | type | scripted? | tested? | notes |
|---|---|---|---|---|---|---|
| 30001 | René “Loup” Arcemont: Party Animal | runner | identity | yes | yes |  |
| 30002 | Wildcat Strike | runner | event |  |  |  |
| 30003 | Carnivore | runner | hardware |  |  |  |
| 30004 | Botulus | runner | program |  |  |  |
| 30005 | Buzzsaw | runner | program |  |  |  |
| 30006 | Cleaver | runner | program | yes | yes |  |
| 30007 | Fermenter | runner | program |  |  |  |
| 30008 | Leech | runner | program |  |  |  |
| 30009 | Cookbook | runner | resource |  |  |  |
| 30010 | Zahya Sadeghi: Versatile Smuggler | runner | identity |  |  |  |
| 30011 | Mutual Favor | runner | event |  |  |  |
| 30012 | Tread Lightly | runner | event |  |  |  |
| 30013 | Docklands Pass | runner | hardware |  |  |  |
| 30014 | Pennyshaver | runner | hardware |  |  |  |
| 30015 | Carmen | runner | program |  |  |  |
| 30016 | Marjanah | runner | program |  |  |  |
| 30017 | Tranquilizer | runner | program |  |  |  |
| 30018 | Red Team | runner | resource |  |  |  |
| 30019 | Tāo Salonga: Telepresence Magician | runner | identity |  |  |  |
| 30020 | Creative Commission | runner | event |  |  |  |
| 30021 | VRcation | runner | event |  |  |  |
| 30022 | DZMZ Optimizer | runner | hardware |  |  |  |
| 30023 | Pantograph | runner | hardware |  |  |  |
| 30024 | Conduit | runner | program |  |  |  |
| 30025 | Echelon | runner | program |  |  |  |
| 30026 | Unity | runner | program |  |  |  |
| 30027 | Telework Contract | runner | resource |  |  |  |
| 30028 | Jailbreak | runner | event |  |  |  |
| 30029 | Overclock | runner | event |  |  |  |
| 30030 | Sure Gamble | runner | event | yes | yes |  |
| 30031 | T400 Memory Diamond | runner | hardware |  |  |  |
| 30032 | Mayfly | runner | program |  |  |  |
| 30033 | Smartware Distributor | runner | resource |  |  |  |
| 30034 | Verbal Plasticity | runner | resource |  |  |  |
| 30035 | Haas-Bioroid: Precision Design | corp | identity |  |  |  |
| 30036 | Luminal Transubstantiation | corp | agenda |  |  |  |
| 30037 | Nico Campaign | corp | asset |  |  |  |
| 30038 | Ansel 1.0 | corp | ice |  |  |  |
| 30039 | Brân 1.0 | corp | ice |  |  |  |
| 30040 | Seamless Launch | corp | operation |  |  |  |
| 30041 | Sprint | corp | operation |  |  |  |
| 30042 | Manegarm Skunkworks | corp | upgrade |  |  |  |
| 30043 | Jinteki: Restoring Humanity | corp | identity |  |  |  |
| 30044 | Longevity Serum | corp | agenda |  |  |  |
| 30045 | Urtica Cipher | corp | asset |  |  |  |
| 30046 | Diviner | corp | ice |  |  |  |
| 30047 | Karunā | corp | ice |  |  |  |
| 30048 | Hansei Review | corp | operation |  |  |  |
| 30049 | Neurospike | corp | operation |  |  |  |
| 30050 | Anoetic Void | corp | upgrade |  |  |  |
| 30051 | NBN: Reality Plus | corp | identity |  |  |  |
| 30052 | Tomorrowʼs Headline | corp | agenda |  |  |  |
| 30053 | Spin Doctor | corp | asset |  |  |  |
| 30054 | Funhouse | corp | ice |  |  |  |
| 30055 | Ping | corp | ice | partial | yes | M4: subroutine only, missing "when rezzed" trigger (needs M6.6 trigger windows) |
| 30056 | Predictive Planogram | corp | operation |  |  |  |
| 30057 | Public Trail | corp | operation |  |  |  |
| 30058 | AMAZE Amusements | corp | upgrade |  |  |  |
| 30059 | Weyland Consortium: Built to Last | corp | identity |  |  |  |
| 30060 | Above the Law | corp | agenda |  |  |  |
| 30061 | Clearinghouse | corp | asset |  |  |  |
| 30062 | Ballista | corp | ice |  |  |  |
| 30063 | Pharos | corp | ice |  |  |  |
| 30064 | Government Subsidy | corp | operation |  |  |  |
| 30065 | Retribution | corp | operation |  |  |  |
| 30066 | Malapert Data Vault | corp | upgrade |  |  |  |
| 30067 | Offworld Office | corp | agenda |  |  |  |
| 30068 | Orbital Superiority | corp | agenda |  |  |  |
| 30069 | Send a Message | corp | agenda |  |  |  |
| 30070 | Superconducting Hub | corp | agenda |  |  |  |
| 30071 | Regolith Mining License | corp | asset |  |  |  |
| 30072 | Palisade | corp | ice | partial | yes | M4: subroutine only, missing conditional +2 str while protecting a remote (M5 static-effects layer) |
| 30073 | Tithe | corp | ice |  |  |  |
| 30074 | Whitespace | corp | ice |  |  |  |
| 30075 | Hedge Fund | corp | operation | yes | yes |  |
| 30076 | The Catalyst: Convention Breaker | runner | identity |  |  |  |
| 30077 | The Syndicate: Profit over Principle | corp | identity |  |  |  |
