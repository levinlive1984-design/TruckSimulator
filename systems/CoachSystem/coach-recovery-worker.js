/* Background search; cancellation is Worker.terminate(), never a game reset. */
'use strict';
importScripts('../../core/physics.js','../MissionSystem/mission-system.js','coach-mission-planner.js','coach-recovery.js?v=18');
self.onmessage=e=>{try{self.postMessage(TruckCoachRecovery.solve(e.data,Physics,TruckMissionSystem,TruckCoachMissionPlanner));}catch(err){self.postMessage({reason:err?.message||String(err)});}};
