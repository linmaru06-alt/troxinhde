import { supabase } from '../supabase';
import { resolveUserIdToUuid } from './messages';
import { K23Tenant, K23Contract, CreateContractParams } from '../../types/k23Tenants';

export async function getOwnerContracts(ownerId: string): Promise<K23Contract[]> {
  const { data, error } = await supabase.from('k23_contracts').select('*, tenant:k23_tenants(*)')
    .eq('owner_id', await resolveUserIdToUuid(ownerId)).order('created_at', {ascending:false});
  if (error) throw error;
  const today = new Date();
  today.setHours(0,0,0,0);
  const soon = new Date(today);
  soon.setDate(today.getDate()+30);
  return (data ?? []).map((c: K23Contract) => {
    const end = new Date(c.end_date);
    if (c.status !== 'active') return c;
    return {...c, status: end < today ? 'expired' : end <= soon ? 'expiring_soon' : 'active'};
  });
}

export async function getOwnerTenants(ownerId: string): Promise<K23Tenant[]> {
  const {data,error} = await supabase.from('k23_tenants').select('*')
    .eq('owner_id', await resolveUserIdToUuid(ownerId)).order('created_at',{ascending:false});
  if (error) throw error;
  return data ?? [];
}

async function changeContract(op: 'create' | 'renew' | 'terminate', payload: object): Promise<K23Contract> {
  const {data,error} = await supabase.rpc(op==='create'&&'tenant_birth_date' in payload&&payload.tenant_birth_date?'contract_059':'contract_056', {op,payload});
  if (error || !data?.id) throw new Error(error?.message || 'Chưa lưu được hợp đồng.');
  return data;
}

export async function createK23Contract(params: CreateContractParams) {
  try {
    const contract = await changeContract('create', params);
    return {success: true, contract};
  } catch (err: any) {
    return {success:false, error:err.message};
  }
}

export async function renewK23Contract(contractId: string, additionalMonths: number) {
  try {
    const updated = await changeContract('renew', {contract_id:contractId, months:additionalMonths});
    return {success:true, newEndDate:updated.end_date};
  } catch (err: any) {
    return {success:false,error:err.message};
  }
}

export async function terminateK23Contract(contractId: string) {
  try {
    await changeContract('terminate', {contract_id:contractId});
    return {success:true};
  } catch (err: any) {
    return {success:false,error:err.message};
  }
}
