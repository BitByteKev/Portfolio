import { MongoClient } from 'mongodb'

let singleton
export async function db(){
  if(!process.env.MONGODB_URI)throw Error('Database not configured')
  if(!singleton){
    const client=new MongoClient(process.env.MONGODB_URI,{
      minPoolSize:0,maxPoolSize:5,maxIdleTimeMS:25000,serverSelectionTimeoutMS:5000,
      connectTimeoutMS:6000,retryWrites:true,appName:'kc-portfolio'
    })
    singleton=client.connect().then(c=>c.db('kc_digital')).catch(e=>{singleton=undefined;throw e})
  }
  return singleton
}
