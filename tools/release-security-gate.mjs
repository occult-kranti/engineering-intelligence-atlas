#!/usr/bin/env node
/** Distribution gate only; source reviews, unit tests and Git pushes stay available. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function evaluateReleaseGate(repoRoot,policy){
 const problems=[];
 if(policy?.schema!=='donna-release-gates/v1'||!Array.isArray(policy.gates)||!policy.gates.length||!policy.lockfiles||typeof policy.lockfiles!=='object')return{ok:false,problems:['The release review is missing or malformed.']};
 for(const [relative,expected] of Object.entries(policy.lockfiles)){
  if(!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)+$/.test(relative)||relative.split('/').some(p=>p==='..'||p==='.')||!/^[a-f0-9]{64}$/.test(expected)){problems.push('The reviewed lock inventory is invalid.');continue;}
  const file=path.join(repoRoot,relative);let fd;
  try{if(fs.realpathSync(file)!==file)throw new Error();fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);const s=fs.fstatSync(fd);if(!s.isFile()||s.size>4*1024*1024)throw new Error();const buffer=Buffer.alloc(s.size+1),size=fs.readSync(fd,buffer,0,buffer.length,0);if(size!==s.size||crypto.createHash('sha256').update(buffer.subarray(0,size)).digest('hex')!==expected)problems.push('Review drift: '+relative);}
  catch{problems.push('Missing or unsafe reviewed lock: '+relative);}
  finally{if(fd!==undefined)fs.closeSync(fd);}
 }
 if(Object.keys(policy.lockfiles).length<1)problems.push('No reviewed dependency lock is recorded.');
 for(const gate of policy.gates){if(!gate||typeof gate.id!=='string'||typeof gate.summary!=='string'||!['open','cleared'].includes(gate.status))problems.push('Invalid release gate record.');else if(gate.status!=='cleared')problems.push(gate.id+': '+gate.summary);else if(!Array.isArray(gate.evidence)||!gate.evidence.length||gate.evidence.some(e=>typeof e!=='string'||!e.trim()))problems.push(gate.id+': clearance evidence is required.');}
 return{ok:problems.length===0,distributionAllowed:problems.length===0,problems};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{if(process.argv.length!==2)throw new Error('No override flag is supported.');const file=path.join(root,'security/release-gates.json'),s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.size>65536)throw new Error('Invalid policy');const result=evaluateReleaseGate(root,JSON.parse(fs.readFileSync(file,'utf8')));process.stdout.write(JSON.stringify(result,null,2)+'\n');process.exitCode=result.ok?0:1;}
 catch{process.stderr.write('Release review could not be verified. Distribution remains blocked; preserve the existing evidence.\n');process.exitCode=1;}
}
