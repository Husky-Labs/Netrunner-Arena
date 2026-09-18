import type { CardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";
import rene from "./30001-rene-loup-arcemont.js";
import wildcatStrike from "./30002-wildcat-strike.js";
import carnivore from "./30003-carnivore.js";
import botulus from "./30004-botulus.js";
import buzzsaw from "./30005-buzzsaw.js";
import cleaver from "./30006-cleaver.js";
import fermenter from "./30007-fermenter.js";
import leech from "./30008-leech.js";
import cookbook from "./30009-cookbook.js";
import zahyaSadeghi from "./30010-zahya-sadeghi.js";
import mutualFavor from "./30011-mutual-favor.js";
import treadLightly from "./30012-tread-lightly.js";
import docklandsPass from "./30013-docklands-pass.js";
import pennyshaver from "./30014-pennyshaver.js";
import carmen from "./30015-carmen.js";
import marjanah from "./30016-marjanah.js";
import tranquilizer from "./30017-tranquilizer.js";
import redTeam from "./30018-red-team.js";
import taoSalonga from "./30019-tao-salonga.js";
import creativeCommission from "./30020-creative-commission.js";
import vrcation from "./30021-vrcation.js";
import dzmzOptimizer from "./30022-dzmz-optimizer.js";
import pantograph from "./30023-pantograph.js";
import conduit from "./30024-conduit.js";
import echelon from "./30025-echelon.js";
import unity from "./30026-unity.js";
import teleworkContract from "./30027-telework-contract.js";
import jailbreak from "./30028-jailbreak.js";
import overclock from "./30029-overclock.js";
import sureGamble from "./30030-sure-gamble.js";
import t400MemoryDiamond from "./30031-t400-memory-diamond.js";
import mayfly from "./30032-mayfly.js";
import smartwareDistributor from "./30033-smartware-distributor.js";
import verbalPlasticity from "./30034-verbal-plasticity.js";
import haasBioroidPrecisionDesign from "./30035-haas-bioroid-precision-design.js";
import luminalTransubstantiation from "./30036-luminal-transubstantiation.js";
import nicoCampaign from "./30037-nico-campaign.js";
import ansel10 from "./30038-ansel-1-0.js";
import bran10 from "./30039-bran-1-0.js";
import seamlessLaunch from "./30040-seamless-launch.js";
import sprint from "./30041-sprint.js";
import manegarmSkunkworks from "./30042-manegarm-skunkworks.js";
import jintekiRestoringHumanity from "./30043-jinteki-restoring-humanity.js";
import longevitySerum from "./30044-longevity-serum.js";
import urticaCipher from "./30045-urtica-cipher.js";
import diviner from "./30046-diviner.js";
import karuna from "./30047-karuna.js";
import hanseiReview from "./30048-hansei-review.js";
import neurospike from "./30049-neurospike.js";
import anoeticVoid from "./30050-anoetic-void.js";
import nbnRealityPlus from "./30051-nbn-reality-plus.js";
import tomorrowsHeadline from "./30052-tomorrows-headline.js";
import spinDoctor from "./30053-spin-doctor.js";
import funhouse from "./30054-funhouse.js";
import ping from "./30055-ping.js";
import predictivePlanogram from "./30056-predictive-planogram.js";
import publicTrail from "./30057-public-trail.js";
import amazeAmusements from "./30058-amaze-amusements.js";
import weylandBuiltToLast from "./30059-weyland-consortium-built-to-last.js";
import aboveTheLaw from "./30060-above-the-law.js";
import clearinghouse from "./30061-clearinghouse.js";
import ballista from "./30062-ballista.js";
import pharos from "./30063-pharos.js";
import governmentSubsidy from "./30064-government-subsidy.js";
import retribution from "./30065-retribution.js";
import malapertDataVault from "./30066-malapert-data-vault.js";
import offworldOffice from "./30067-offworld-office.js";
import orbitalSuperiority from "./30068-orbital-superiority.js";
import sendAMessage from "./30069-send-a-message.js";
import superconductingHub from "./30070-superconducting-hub.js";
import regolithMiningLicense from "./30071-regolith-mining-license.js";
import palisade from "./30072-palisade.js";
import tithe from "./30073-tithe.js";
import whitespace from "./30074-whitespace.js";
import hedgeFund from "./30075-hedge-fund.js";

/** Every card script, in card-code order. A new card file goes here too (test/cards/registry.test.ts checks). */
const REGISTRY: Record<string, CardScript> = Object.fromEntries(
  [
    rene,
    wildcatStrike,
    carnivore,
    botulus,
    buzzsaw,
    cleaver,
    fermenter,
    leech,
    cookbook,
    zahyaSadeghi,
    mutualFavor,
    treadLightly,
    docklandsPass,
    pennyshaver,
    carmen,
    marjanah,
    tranquilizer,
    redTeam,
    taoSalonga,
    creativeCommission,
    vrcation,
    dzmzOptimizer,
    pantograph,
    conduit,
    echelon,
    unity,
    teleworkContract,
    jailbreak,
    overclock,
    sureGamble,
    t400MemoryDiamond,
    mayfly,
    smartwareDistributor,
    verbalPlasticity,
    haasBioroidPrecisionDesign,
    luminalTransubstantiation,
    nicoCampaign,
    ansel10,
    bran10,
    seamlessLaunch,
    sprint,
    manegarmSkunkworks,
    jintekiRestoringHumanity,
    longevitySerum,
    urticaCipher,
    diviner,
    karuna,
    hanseiReview,
    neurospike,
    anoeticVoid,
    nbnRealityPlus,
    tomorrowsHeadline,
    spinDoctor,
    funhouse,
    ping,
    predictivePlanogram,
    publicTrail,
    amazeAmusements,
    weylandBuiltToLast,
    aboveTheLaw,
    clearinghouse,
    ballista,
    pharos,
    governmentSubsidy,
    retribution,
    malapertDataVault,
    offworldOffice,
    orbitalSuperiority,
    sendAMessage,
    superconductingHub,
    regolithMiningLicense,
    palisade,
    tithe,
    whitespace,
    hedgeFund,
  ].map((script) => [script.code, script])
);

/** A card with no scripted behavior (pure stats) registers nothing and is legal to look up (spec §7.1). */
export function getCardScript(code: CardCode): CardScript | undefined {
  return REGISTRY[code];
}
