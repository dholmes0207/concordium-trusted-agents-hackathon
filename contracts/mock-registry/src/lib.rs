//! Test-only stand-in for the Agent Registry's CIS-2 style `balanceOf`: the owners are fixed at init.
//! Used by the bond contract's integration tests; never deployed.
#![no_std]

use concordium_cis2::{BalanceOfQueryParams, BalanceOfQueryResponse, TokenAmountU64, TokenIdU64};
use concordium_std::*;

#[derive(Serialize, SchemaType, Clone)]
pub struct Owners(pub Vec<(TokenIdU64, AccountAddress)>);

#[init(contract = "mock_registry", parameter = "Owners")]
fn init(ctx: &InitContext, _sb: &mut StateBuilder) -> InitResult<Owners> {
    Ok(ctx.parameter_cursor().get()?)
}

#[receive(contract = "mock_registry", name = "balanceOf", parameter = "BalanceOfQueryParams<TokenIdU64>", return_value = "BalanceOfQueryResponse<TokenAmountU64>")]
fn balance_of(ctx: &ReceiveContext, host: &Host<Owners>) -> ReceiveResult<BalanceOfQueryResponse<TokenAmountU64>> {
    let q: BalanceOfQueryParams<TokenIdU64> = ctx.parameter_cursor().get()?;
    let owners = &host.state().0;
    let out = q.queries.iter().map(|x| {
        let held = owners.iter().any(|(t, a)| *t == x.token_id && Address::Account(*a) == x.address);
        TokenAmountU64(if held { 1 } else { 0 })
    }).collect();
    Ok(BalanceOfQueryResponse(out))
}
